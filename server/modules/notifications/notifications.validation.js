import Joi from "joi";

export const stockAlertsQuerySchema = Joi.object({
  location: Joi.string().valid("WAREHOUSE", "SHELF").allow("", null).default(null),
  days: Joi.number().integer().min(0).max(365).default(60),
});
