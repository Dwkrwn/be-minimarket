/**
 * Dashboard service: menyusun payload role-aware dari data Supabase.
 *
 * Aturan penting:
 * - KASIR tidak boleh menerima omzet, total transaksi, ekspektasi kas, atau
 *   agregat shift OPEN (blind closing). Yang dikirim hanya status shift miliknya
 *   dan daftar struk miliknya tanpa agregat.
 * - GUDANG tidak menerima data penjualan.
 * - ADMIN / SUPER_ADMIN menerima ringkasan penuh.
 */
import { dashboardRepository as repo } from "./dashboard.repository.js";

const JAKARTA_TZ = "Asia/Jakarta";
const DAY_MS = 24 * 60 * 60 * 1000;
const MANAGER_KEYS = ["ADMIN", "SUPER_ADMIN"];

const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: JAKARTA_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const labelFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  day: "2-digit",
  month: "short",
});

function jakartaDayKey(date) {
  return dayKeyFormatter.format(date);
}

function shiftDayKey(key, days) {
  const utc = new Date(`${key}T00:00:00.000Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

function dayRange(key) {
  // WIB = UTC+7. Menentukan batas hari toko, bukan batas UTC.
  const from = new Date(`${key}T00:00:00.000+07:00`);
  return { from, to: new Date(from.getTime() + DAY_MS) };
}

const MAX_RANGE_DAYS = 93;

function buildWindow(days = 7) {
  const todayKey = jakartaDayKey(new Date());
  const fromKey = shiftDayKey(todayKey, -(days - 1));
  return buildWindowFromKeys(fromKey, todayKey);
}

function buildWindowFromKeys(fromKey, toKey) {
  const keys = [];
  let cur = fromKey;
  let guard = 0;
  while (cur <= toKey && guard < MAX_RANGE_DAYS) {
    keys.push(cur);
    cur = shiftDayKey(cur, 1);
    guard += 1;
  }

  // Fallback aman bila input tidak valid.
  if (keys.length === 0) {
    return buildWindow(7);
  }

  const first = dayRange(keys[0]);
  const last = dayRange(keys[keys.length - 1]);
  return {
    todayKey: keys[keys.length - 1],
    fromKey: keys[0],
    toKey: keys[keys.length - 1],
    keys,
    from: first.from,
    to: last.to,
  };
}

function resolveWindow(options = {}) {
  const { dateFrom, dateTo } = options;
  if (dateFrom && dateTo) {
    return buildWindowFromKeys(dateFrom, dateTo);
  }
  return buildWindow(7);
}

function round2(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

function buildDailySeries(keys, rows, getDate, getValue) {
  const buckets = new Map(
    keys.map((key) => [key, { count: 0, total: 0 }]),
  );

  rows.forEach((row) => {
    const key = jakartaDayKey(getDate(row));
    const bucket = buckets.get(key);
    if (!bucket) return;
    bucket.count += 1;
    bucket.total += Number(getValue(row) || 0);
  });

  return keys.map((key) => ({
    period: key,
    label: labelFormatter.format(new Date(`${key}T00:00:00.000Z`)),
    count: buckets.get(key).count,
    total: round2(buckets.get(key).total),
  }));
}

function mapManagerOrders(rows) {
  return rows.map((row) => ({
    no: row.no_struk,
    waktu: row.createdAt,
    keterangan: `${row.shift?.no_shift || "-"} · ${row.user?.name || "-"}`,
    metode_bayar: row.metode_bayar,
    amount: round2(row.total_amount),
    status: row.status,
  }));
}

function mapReceipts(rows) {
  return rows.map((row) => ({
    no: row.no_gr,
    waktu: row.tgl_gr,
    keterangan: row.po?.supplier?.nama_supplier || row.po?.no_po || "-",
    no_po: row.po?.no_po || "-",
    status: row.status,
  }));
}

function mapPurchaseOrders(rows) {
  return rows.map((row) => ({
    no: row.no_po,
    waktu: row.tgl_po,
    keterangan: row.supplier?.nama_supplier || "-",
    amount: round2(row.total_amount),
    status: row.status,
  }));
}

export function serializeConfig(record) {
  if (!record) return null;
  return {
    id: record.id,
    m_role_id: record.m_role_id,
    nama_dashboard: record.nama_dashboard,
    deskripsi: record.deskripsi,
    config: record.config,
    is_active: record.is_active,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export async function getRoles() {
  const roles = await repo.listRoles();
  return roles.map((role) => ({
    id: role.id,
    nama_role: role.nama_role,
    kode_role: role.kode_role,
    system_key: role.system_key,
  }));
}

export async function getConfig(roleId) {
  return serializeConfig(await repo.findConfig(roleId ?? null));
}

export async function saveConfig(payload) {
  return serializeConfig(await repo.saveConfig(payload));
}

export async function getMetrics(user, options = {}) {
  const roleKey = user?.role?.system_key || "";
  const isManager = MANAGER_KEYS.includes(roleKey);
  const isCashier = roleKey === "KASIR";
  const isWarehouse = roleKey === "GUDANG";

  const window = resolveWindow(options);
  const scope = {
    role_key: roleKey || null,
    role_label: user?.role?.nama_role || null,
    is_manager: isManager,
    timezone: JAKARTA_TZ,
  };

  const result = {
    generated_at: new Date().toISOString(),
    scope,
    period: {
      from: window.fromKey,
      to: window.toKey,
      days: window.keys.length,
    },
    summary: {},
    charts: {},
    recent: {},
  };

  if (isManager) {
    const [sales, shifts, poPending, grToday, unpaid, unpaidAmount, returns] =
      await Promise.all([
        repo.aggregateSales({ from: window.from, to: window.to }),
        repo.countOpenShifts(),
        repo.countPoPending(),
        repo.countGoodsReceipts({ from: window.from, to: window.to }),
        repo.countUnpaidInvoices(),
        repo.sumUnpaidInvoices(),
        repo.countIssuedReturns(),
      ]);

    const transactions = sales._count._all;
    const totalSales = Number(sales._sum.total_amount || 0);

    result.summary = {
      sales_today: round2(totalSales),
      transactions_today: transactions,
      avg_basket: transactions ? round2(totalSales / transactions) : 0,
      open_shifts: shifts,
      po_pending: poPending,
      goods_receipt_today: grToday,
      unpaid_invoices: unpaid,
      unpaid_amount: round2(unpaidAmount._sum.net_payable || 0),
      returns_issued: returns,
    };

    const [salesRows, paymentRows, poStatusRows, receiptRows] =
      await Promise.all([
        repo.getSalesRows({ from: window.from, to: window.to, limit: 500 }),
        repo.getPaymentMethodRows({ from: window.from, to: window.to }),
        repo.getPoStatusRows(),
        repo.getReceiptRowsForChart({ from: window.from, to: window.to }),
      ]);

    result.charts = {
      sales_daily: buildDailySeries(
        window.keys,
        salesRows,
        (row) => row.createdAt,
        (row) => row.total_amount,
      ),
      payment_methods: paymentRows.map((row) => ({
        label: row.metode_bayar,
        count: row._count._all,
        total: round2(row._sum.total_amount || 0),
      })),
      po_status: poStatusRows.map((row) => ({
        label: row.status,
        count: row._count._all,
      })),
      receiving_daily: buildDailySeries(
        window.keys,
        receiptRows,
        (row) => row.tgl_gr,
        () => 1,
      ),
    };

    const [orders, receipts, purchaseOrders] = await Promise.all([
      repo.getSalesRows({ from: window.from, to: window.to, limit: 5 }),
      repo.getGoodsReceiptRows({ from: window.from, to: window.to, limit: 5 }),
      repo.getPurchaseOrderRows(5),
    ]);

    result.recent = {
      orders: mapManagerOrders(orders),
      goods_receipts: mapReceipts(receipts),
      purchase_orders: mapPurchaseOrders(purchaseOrders),
    };

    return result;
  }

  if (isCashier) {
    // Blind closing: tidak ada angka omzet/agregat sama sekali.
    const [shift, orders] = await Promise.all([
      repo.findActiveShift(user?.id),
      repo.getCashierOrders(user?.id, { from: window.from, to: window.to, limit: 5 }),
    ]);

    result.summary = {
      my_shift_status: {
        status: shift?.status || "NONE",
        no_shift: shift?.no_shift || null,
        opened_at: shift?.opened_at || null,
      },
    };
    result.recent = {
      orders: orders.map((order) => ({
        no: order.no_struk,
        waktu: order.createdAt,
        keterangan: order.metode_bayar,
        status: order.status,
      })),
    };
    return result;
  }

  if (isWarehouse) {
    const [poPending, grToday, returns, poStatusRows, receipts, purchaseOrders] =
      await Promise.all([
        repo.countPoPending(),
        repo.countGoodsReceipts({ from: window.from, to: window.to }),
        repo.countIssuedReturns(),
        repo.getPoStatusRows(),
        repo.getGoodsReceiptRows({ from: window.from, to: window.to, limit: 5 }),
        repo.getPurchaseOrderRows(5),
      ]);

    result.summary = {
      po_pending: poPending,
      goods_receipt_today: grToday,
      returns_issued: returns,
    };
    result.charts = {
      po_status: poStatusRows.map((row) => ({
        label: row.status,
        count: row._count._all,
      })),
    };
    result.recent = {
      goods_receipts: mapReceipts(receipts),
      purchase_orders: mapPurchaseOrders(purchaseOrders),
    };
    return result;
  }

  // Role lain: hanya identitas dan informasi aman.
  return result;
}
