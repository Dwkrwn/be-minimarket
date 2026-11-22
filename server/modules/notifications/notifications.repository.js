/**
 * Notifications repository.
 *
 * Satu-satunya tempat query Prisma untuk modul notifikasi. Modul ini sengaja
 * tidak menambah tabel: alert stok dihitung dari m_item_rop + t_stock, sedangkan
 * data batch/expired tidak tersedia di skema aktif.
 */
import prisma from "../../../src/config/database.js";

const STOCK_LOCATIONS = ["WAREHOUSE", "SHELF"];

export async function listRopWithStocks({ location = null } = {}) {
  const stockWhere = STOCK_LOCATIONS.includes(location) ? { location } : {};

  return prisma.m_item_rop.findMany({
    where: { item: { is_active: true } },
    include: {
      item: {
        select: {
          id: true,
          barcode: true,
          nama_barang: true,
          uom: {
            select: {
              id: true,
              kode_uom: true,
              nama_uom: true,
              satuan_dasar: true,
            },
          },
          stocks: {
            where: stockWhere,
            select: { location: true, qty: true },
          },
        },
      },
    },
    orderBy: { item: { nama_barang: "asc" } },
    take: 1000,
  });
}

/**
 * Skema aktif Supabase menyatakan "tiadakan batch expired", jadi tidak ada
 * kolom expired_date/no_batch yang bisa di-query. Fungsi ini disiapkan agar
 * kontrak response tetap stabil bila suatu hari pelacakan expired aktif lagi.
 */
export async function listExpiredAlerts() {
  return [];
}

export const notificationsRepository = {
  listRopWithStocks,
  listExpiredAlerts,
};
