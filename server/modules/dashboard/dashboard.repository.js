/**
 * Dashboard repository.
 *
 * Satu-satunya tempat query Prisma untuk modul dashboard. Semua query memakai
 * instance prisma yang sama dengan modul inventory/purchasing/pos, sehingga
 * terhubung ke database Supabase yang sama (src/config/database.js).
 */
import prisma from "../../../src/config/database.js";

const COMPLETED = "COMPLETED";
const OPEN = "OPEN";
const PO_PENDING = ["ORDERED", "PARTIAL_RECEIVED"];
const GR_ACTIVE = ["RECEIVED", "VERIFIED"];
const INVOICE_UNPAID = ["UNPAID", "OVERDUE"];

export async function listRoles() {
  return prisma.m_role.findMany({
    where: { is_active: true },
    select: {
      id: true,
      nama_role: true,
      kode_role: true,
      system_key: true,
    },
    orderBy: { nama_role: "asc" },
  });
}

export async function findConfig(roleId) {
  return prisma.m_dashboard.findFirst({
    where: { m_role_id: roleId ?? null },
  });
}

export async function saveConfig(payload) {
  const data = {
    m_role_id: payload.m_role_id ?? null,
    nama_dashboard: payload.nama_dashboard,
    deskripsi: payload.deskripsi ?? null,
    config: payload.config,
    is_active: payload.is_active ?? true,
  };

  const existing = await findConfig(data.m_role_id);
  if (existing) {
    return prisma.m_dashboard.update({
      where: { id: existing.id },
      data,
    });
  }

  return prisma.m_dashboard.create({ data });
}

export async function countOpenShifts() {
  return prisma.t_cashier_shift.count({ where: { status: OPEN } });
}

export async function aggregateSales({ from, to }) {
  return prisma.t_pos_order.aggregate({
    where: { status: COMPLETED, createdAt: { gte: from, lt: to } },
    _sum: { total_amount: true },
    _count: { _all: true },
  });
}

export async function getSalesRows({ from, to, limit = 5 }) {
  return prisma.t_pos_order.findMany({
    where: { status: COMPLETED, createdAt: { gte: from, lt: to } },
    take: limit,
    select: {
      id: true,
      no_struk: true,
      createdAt: true,
      total_amount: true,
      metode_bayar: true,
      status: true,
      user_id: true,
      shift: { select: { no_shift: true } },
      user: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getPaymentMethodRows({ from, to }) {
  return prisma.t_pos_order.groupBy({
    by: ["metode_bayar"],
    where: { status: COMPLETED, createdAt: { gte: from, lt: to } },
    _sum: { total_amount: true },
    _count: { _all: true },
    orderBy: { metode_bayar: "asc" },
  });
}

export async function findActiveShift(userId) {
  return prisma.t_cashier_shift.findFirst({
    where: { user_id: userId, status: OPEN },
    select: {
      id: true,
      no_shift: true,
      opened_at: true,
      status: true,
    },
    orderBy: { opened_at: "desc" },
  });
}

export async function getCashierOrders(userId, { from, to, limit = 5 } = {}) {
  return prisma.t_pos_order.findMany({
    where: {
      user_id: userId,
      status: COMPLETED,
      ...(from && to ? { createdAt: { gte: from, lt: to } } : {}),
    },
    select: {
      no_struk: true,
      createdAt: true,
      metode_bayar: true,
      status: true,
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

export async function countPoPending() {
  return prisma.t_purchase_order.count({
    where: { status: { in: PO_PENDING } },
  });
}

export async function getPoStatusRows() {
  return prisma.t_purchase_order.groupBy({
    by: ["status"],
    _count: { _all: true },
    orderBy: { status: "asc" },
  });
}

export async function getPurchaseOrderRows(limit = 5) {
  return prisma.t_purchase_order.findMany({
    select: {
      no_po: true,
      tgl_po: true,
      status: true,
      total_amount: true,
      supplier: { select: { nama_supplier: true } },
    },
    orderBy: { tgl_po: "desc" },
    take: limit,
  });
}

export async function countGoodsReceipts({ from, to }) {
  return prisma.t_goods_receipt.count({
    where: { status: { in: GR_ACTIVE }, tgl_gr: { gte: from, lt: to } },
  });
}

export async function getGoodsReceiptRows({ from, to, limit = 5 }) {
  return prisma.t_goods_receipt.findMany({
    where: { status: { in: GR_ACTIVE }, tgl_gr: { gte: from, lt: to } },
    select: {
      no_gr: true,
      tgl_gr: true,
      status: true,
      po: {
        select: {
          no_po: true,
          supplier: { select: { nama_supplier: true } },
        },
      },
    },
    orderBy: { tgl_gr: "desc" },
    take: limit,
  });
}

export async function getReceiptRowsForChart({ from, to }) {
  return prisma.t_goods_receipt.findMany({
    where: { status: { in: GR_ACTIVE }, tgl_gr: { gte: from, lt: to } },
    select: { id: true, tgl_gr: true },
  });
}

export async function countUnpaidInvoices() {
  return prisma.t_purchase_invoice.count({
    where: { status: { in: INVOICE_UNPAID } },
  });
}

export async function sumUnpaidInvoices() {
  return prisma.t_purchase_invoice.aggregate({
    where: { status: { in: INVOICE_UNPAID } },
    _sum: { net_payable: true },
  });
}

export async function countIssuedReturns() {
  return prisma.t_purchase_return.count({ where: { status: "ISSUED" } });
}

export const dashboardRepository = {
  listRoles,
  findConfig,
  saveConfig,
  countOpenShifts,
  aggregateSales,
  getSalesRows,
  getPaymentMethodRows,
  findActiveShift,
  getCashierOrders,
  countPoPending,
  getPoStatusRows,
  getPurchaseOrderRows,
  countGoodsReceipts,
  getGoodsReceiptRows,
  getReceiptRowsForChart,
  countUnpaidInvoices,
  sumUnpaidInvoices,
  countIssuedReturns,
};
