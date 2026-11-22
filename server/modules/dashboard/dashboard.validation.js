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
