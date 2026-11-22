import { wrap } from "../../../src/core/utils/helpers.js";
import { validate } from "../../../src/core/utils/validation.js";
import * as service from "./notifications.service.js";
import { stockAlertsQuerySchema } from "./notifications.validation.js";

export const getStockAlerts = wrap(async (req, res) => {
  const query = validate(stockAlertsQuerySchema, req.query);
  const data = await service.getStockAlerts(req.user, query);
  res.json({ status: "success", ...data });
});
