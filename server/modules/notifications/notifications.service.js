/**
 * Notifications service: menyusun alert notifikasi tanpa tabel baru.
 *
 * Sumber data:
 * - alert stok minimum/ROP: m_item_rop + t_stock
 * - alert expired: tidak tersedia karena skema aktif tidak menyimpan
 *   batch_number/expired_date. Kontrak tetap mengirim array `expired` kosong
 *   dan meta `expired_supported: false` agar frontend tidak menebak.
 */
import { notificationsRepository as repo } from "./notifications.repository.js";

const ROLE_KEYS = {
  ADMIN: "ADMIN",
  SUPER_ADMIN: "SUPER_ADMIN",
  GUDANG: "GUDANG",
};

const EXPIRED_REASON =
  "Skema aktif tidak menyimpan batch_number/expired_date pada t_stock";

function numberOrZero(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function mapLowStockAlert(row, location = null) {
  const rop = row || {};
  const item = rop.item || {};
  const stocks = Array.isArray(item.stocks) ? item.stocks : [];

  const ropPcs = numberOrZero(rop.rop_pcs);
  const safetyStock = numberOrZero(rop.safety_stock_pcs);
  const batas = ropPcs > 0 ? ropPcs : safetyStock;
  const stok = stocks.reduce((sum, stock) => sum + numberOrZero(stock.qty), 0);

  // Tanpa ambang batas yang valid, item bukan alert (hindari false positive).
  if (batas <= 0 || stok > batas) return null;

  const maxStock = numberOrZero(rop.max_stock_pcs);
  const suggestedQty = Math.max(
    maxStock > 0 ? maxStock - stok : batas * 2 - stok,
    0,
  );
  const tingkat = safetyStock > 0 && stok <= safetyStock ? "kritis" : "warning";

  return {
    id: `min-stock:${item.id}`,
    item_id: item.id,
    kode_item: item.barcode || null,
    nama_item: item.nama_barang || "-",
    uom: item.uom
      ? {
          id: item.uom.id,
          kode_uom: item.uom.kode_uom,
          nama_uom: item.uom.nama_uom,
          satuan_dasar: item.uom.satuan_dasar,
        }
      : null,
    stok,
    batas,
    rop_pcs: ropPcs,
    safety_stock: safetyStock,
    max_stock: maxStock,
    suggested_qty: suggestedQty,
    lokasi: location || "SEMUA",
    no_batch: null,
    expired_date: null,
    hari_menuju_expired: null,
    tingkat,
  };
}

export async function getStockAlerts(user, query = {}) {
  const roleKey = user?.role?.system_key || null;
  const location = query.location || null;
  const days = numberOrZero(query.days ?? 60);

  const [ropRows, expiredRows] = await Promise.all([
    repo.listRopWithStocks({ location }),
    repo.listExpiredAlerts({ days }),
  ]);

  const minStock = ropRows
    .map((row) => mapLowStockAlert(row, location))
    .filter(Boolean)
    .sort((a, b) => {
      if (a.tingkat !== b.tingkat) return a.tingkat === "kritis" ? -1 : 1;
      return a.stok - b.stok || a.nama_item.localeCompare(b.nama_item);
    });

  return {
    data: {
      min_stock: minStock,
      expired: expiredRows,
    },
    counts: {
      min_stock: minStock.length,
      expired: expiredRows.length,
      total: minStock.length + expiredRows.length,
    },
    scope: {
      role_key: roleKey,
      is_manager: [ROLE_KEYS.ADMIN, ROLE_KEYS.SUPER_ADMIN].includes(roleKey),
      can_view_stock_alerts: true,
    },
    generated_at: new Date().toISOString(),
    meta: {
      days,
      expired_supported: false,
      expired_reason: EXPIRED_REASON,
    },
  };
}
