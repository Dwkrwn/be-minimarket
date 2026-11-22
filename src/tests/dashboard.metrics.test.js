import test, { afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { dashboardRepository as repo } from "../../server/modules/dashboard/dashboard.repository.js";
import { getMetrics } from "../../server/modules/dashboard/dashboard.service.js";
import { dashboardConfigSchema } from "../../server/modules/dashboard/dashboard.validation.js";

const ADMIN = {
  id: "admin-1",
  role: { id: "role-admin", system_key: "ADMIN", nama_role: "Admin" },
};
const KASIR = {
  id: "kasir-1",
  role: { id: "role-kasir", system_key: "KASIR", nama_role: "Kasir" },
};
const GUDANG = {
  id: "gudang-1",
  role: { id: "role-gudang", system_key: "GUDANG", nama_role: "Gudang" },
};

function mockCommonRepository() {
  mock.method(repo, "countPoPending", async () => 3);
  mock.method(repo, "getPoStatusRows", async () => [
    { status: "ORDERED", _count: { _all: 2 } },
    { status: "PARTIAL_RECEIVED", _count: { _all: 1 } },
  ]);
  mock.method(repo, "countGoodsReceipts", async () => 4);
  mock.method(repo, "countIssuedReturns", async () => 1);
  mock.method(
    repo,
    "getGoodsReceiptRows",
    async () => [
      {
        no_gr: "GR-001",
        tgl_gr: new Date(),
        status: "RECEIVED",
        po: { no_po: "PO-001", supplier: { nama_supplier: "Supplier A" } },
      },
    ],
  );
  mock.method(repo, "getPurchaseOrderRows", async () => [
    {
      no_po: "PO-001",
      tgl_po: new Date(),
      status: "ORDERED",
      total_amount: 1250000,
      supplier: { nama_supplier: "Supplier A" },
    },
  ]);
}

afterEach(() => mock.restoreAll());

test("metrik Admin memuat ringkasan penjualan, pembelian, grafik, dan aktivitas", async () => {
  mockCommonRepository();
  mock.method(repo, "aggregateSales", async () => ({
    _sum: { total_amount: 2500000 },
    _count: { _all: 25 },
  }));
  mock.method(repo, "countOpenShifts", async () => 2);
  mock.method(repo, "countUnpaidInvoices", async () => 5);
  mock.method(repo, "sumUnpaidInvoices", async () => ({
    _sum: { net_payable: 7500000 },
  }));
  mock.method(repo, "getSalesRows", async () => [
    {
      no_struk: "STR-001",
      createdAt: new Date(),
      total_amount: 100000,
      metode_bayar: "TUNAI",
      status: "COMPLETED",
      user_id: "kasir-1",
      shift: { no_shift: "SFT-001" },
      user: { name: "Kasir Satu" },
    },
  ]);
  mock.method(repo, "getPaymentMethodRows", async () => [
    {
      metode_bayar: "TUNAI",
      _count: { _all: 20 },
      _sum: { total_amount: 2000000 },
    },
  ]);
  mock.method(repo, "getReceiptRowsForChart", async () => [
    { id: "gr-1", tgl_gr: new Date() },
  ]);

  const data = await getMetrics(ADMIN);

  assert.equal(data.scope.is_manager, true);
  assert.equal(data.summary.sales_today, 2500000);
  assert.equal(data.summary.transactions_today, 25);
  assert.equal(data.summary.avg_basket, 100000);
  assert.equal(data.summary.open_shifts, 2);
  assert.equal(data.summary.po_pending, 3);
  assert.equal(data.summary.goods_receipt_today, 4);
  assert.equal(data.summary.unpaid_invoices, 5);
  assert.equal(data.summary.returns_issued, 1);
  assert.equal(data.charts.sales_daily.length, 7);
  assert.equal(data.charts.payment_methods[0].label, "TUNAI");
  assert.equal(data.recent.orders[0].no, "STR-001");
  assert.equal(data.recent.goods_receipts[0].no, "GR-001");
  assert.equal(data.recent.purchase_orders[0].no, "PO-001");
});

test("metrik Kasir patuh blind closing: tanpa omzet dan agregat shift OPEN", async () => {
  mock.method(repo, "findActiveShift", async () => ({
    id: "shift-1",
    no_shift: "SFT-001",
    opened_at: new Date(),
    status: "OPEN",
  }));
  mock.method(repo, "getCashierOrders", async () => [
    {
      no_struk: "STR-001",
      createdAt: new Date(),
      metode_bayar: "TUNAI",
      status: "COMPLETED",
    },
  ]);

  const data = await getMetrics(KASIR);

  assert.equal(data.scope.is_manager, false);
  assert.equal(data.summary.my_shift_status.status, "OPEN");
  assert.equal(data.summary.my_shift_status.no_shift, "SFT-001");
  assert.equal(data.recent.orders[0].no, "STR-001");

  for (const forbidden of [
    "sales_today",
    "transactions_today",
    "avg_basket",
    "open_shifts",
    "ekspektasi_kas_laci",
    "total_omzet",
    "selisih",
  ]) {
    assert.equal(
      Object.hasOwn(data.summary, forbidden),
      false,
      `Kasir tidak boleh menerima ${forbidden}`,
    );
  }
  assert.equal(Object.hasOwn(data.recent.orders[0], "amount"), false);
  assert.deepEqual(data.charts, {});
});

test("metrik Gudang tidak memuat data penjualan", async () => {
  mockCommonRepository();

  const data = await getMetrics(GUDANG);

  assert.equal(data.summary.po_pending, 3);
  assert.equal(data.summary.goods_receipt_today, 4);
  assert.equal(Object.hasOwn(data.summary, "sales_today"), false);
  assert.equal(Object.hasOwn(data.summary, "transactions_today"), false);
  assert.equal(Object.hasOwn(data.charts, "sales_daily"), false);
  assert.equal(data.recent.purchase_orders[0].no, "PO-001");
});

test("skema konfigurasi menolak widget dengan tipe/metrik tidak valid", () => {
  const base = {
    nama_dashboard: "Dashboard Toko",
    config: [
      {
        id: "kpi-1",
        title: "Omzet Hari Ini",
        type: "kpi",
        metric: "sales_today",
        grid_span: 3,
        color: "blue",
      },
    ],
  };

  assert.equal(dashboardConfigSchema.validate(base).error, undefined);

  const invalid = dashboardConfigSchema.validate({
    ...base,
    config: [{ ...base.config[0], type: "video" }],
  });
  assert.ok(invalid.error);
});
