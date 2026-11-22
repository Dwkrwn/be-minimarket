import test, { afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { requireRoles } from "../core/middlewares/auth.js";
import { notificationsRepository as repo } from "../../server/modules/notifications/notifications.repository.js";
import { getStockAlerts } from "../../server/modules/notifications/notifications.service.js";

const GUDANG = { id: "gudang-1", role: { system_key: "GUDANG" } };
const ADMIN = { id: "admin-1", role: { system_key: "ADMIN" } };
const SUPER_ADMIN = { id: "super-1", role: { system_key: "SUPER_ADMIN" } };
const KASIR = { id: "kasir-1", role: { system_key: "KASIR" } };

function makeRopRow({ id, nama, rop, safety, qty, max = 100 }) {
  return {
    rop_pcs: rop,
    safety_stock_pcs: safety,
    max_stock_pcs: max,
    item: {
      id,
      barcode: `BAR-${id}`,
      nama_barang: nama,
      uom: { id: `uom-${id}`, kode_uom: "PCS", nama_uom: "Piece", satuan_dasar: "Pcs" },
      stocks: [{ location: "SHELF", qty }],
    },
  };
}

function mockRepository(rows) {
  mock.method(repo, "listRopWithStocks", async () => rows);
  mock.method(repo, "listExpiredAlerts", async () => []);
}

afterEach(() => mock.restoreAll());

test("alert stok memakai ROP sebagai batas dan menandai stok kritis", async () => {
  mockRepository([
    makeRopRow({ id: "a", nama: "Indomie", rop: 10, safety: 6, qty: 4 }),
    makeRopRow({ id: "b", nama: "Aqua", rop: 10, safety: 6, qty: 8 }),
  ]);

  const result = await getStockAlerts(GUDANG, { days: 30, location: null });
  const [kritis, warning] = result.data.min_stock;

  assert.equal(result.counts.total, 2);
  assert.equal(result.counts.expired, 0);
  assert.equal(result.meta.expired_supported, false);
  assert.equal(kritis.tingkat, "kritis");
  assert.equal(kritis.batas, 10);
  assert.equal(kritis.stok, 4);
  assert.equal(kritis.suggested_qty, 96);
  assert.equal(kritis.no_batch, null);
  assert.equal(kritis.expired_date, null);
  assert.equal(warning.tingkat, "warning");
  assert.equal(result.scope.can_view_stock_alerts, true);
});

test("item tanpa ambang batas tidak dianggap alert", async () => {
  mockRepository([
    makeRopRow({ id: "c", nama: "Tanpa ROP", rop: 0, safety: 0, qty: 0 }),
    makeRopRow({ id: "d", nama: "Aman", rop: 5, safety: 2, qty: 20 }),
  ]);

  const result = await getStockAlerts(ADMIN, {});
  assert.equal(result.data.min_stock.length, 0);
  assert.equal(result.counts.total, 0);
});

test("Gudang, Admin, dan Super Admin diizinkan; Kasir ditolak", () => {
  const guard = requireRoles("GUDANG", "ADMIN", "SUPER_ADMIN");

  function runGuard(user) {
    let statusCode = 200;
    let passed = false;
    const req = { user };
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };
    guard(req, res, () => {
      passed = true;
    });
    return { passed, statusCode };
  }

  assert.equal(runGuard(GUDANG).passed, true);
  assert.equal(runGuard(ADMIN).passed, true);
  assert.equal(runGuard(SUPER_ADMIN).passed, true);
  assert.equal(runGuard(KASIR).passed, false);
  assert.equal(runGuard(KASIR).statusCode, 403);
});
