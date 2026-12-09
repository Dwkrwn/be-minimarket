import Joi from "joi";
import { optionalUuid, text } from "../../../src/core/utils/validation.js";

const widgetSchema = Joi.object({
  id: Joi.string().trim().max(100).required(),
  title: Joi.string().trim().max(150).required(),
  subtitle: Joi.string().trim().max(200).allow("", null).default(""),
  type: Joi.string()
    .valid("kpi", "bar", "line", "doughnut", "pie", "area", "table")
    .required(),
  metric: Joi.string().trim().max(100).required(),
  grid_span: Joi.number().integer().min(3).max(12).required(),
  color: Joi.string()
    .valid("blue", "emerald", "purple", "amber", "rose")
    .required(),
  is_active: Joi.boolean().default(true),
});

export const dashboardConfigSchema = Joi.object({
  m_role_id: optionalUuid.default(null),
  nama_dashboard: Joi.string().trim().max(150).required(),
  deskripsi: text(500),
  config: Joi.array().items(widgetSchema).min(1).max(50).required(),
  is_active: Joi.boolean().default(true),
});

export const dashboardRoleQuerySchema = Joi.object({
  m_role_id: optionalUuid.default(null),
});

const DATE_KEY = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).message(
  "Tanggal harus berformat YYYY-MM-DD",
);

export const dashboardMetricsQuerySchema = Joi.object({
  date_from: DATE_KEY.optional(),
  date_to: DATE_KEY.optional(),
})
  .and("date_from", "date_to")
  .custom((value, helpers) => {
    const { date_from: from, date_to: to } = value;
    if (!from || !to) return value;

    const fromDate = new Date(`${from}T00:00:00.000Z`);
    const toDate = new Date(`${to}T00:00:00.000Z`);
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
      return helpers.error("any.invalid");
    }
    if (from > to) {
      return helpers.message("date_from tidak boleh lebih besar dari date_to");
    }

    const diffDays = Math.floor((toDate - fromDate) / 86400000) + 1;
    if (diffDays > 93) {
      return helpers.message("Rentang tanggal maksimal 93 hari");
    }

    return value;
  }, "date range validation");
