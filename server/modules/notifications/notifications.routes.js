import { Router } from "express";
import {
  authenticate,
  requireRoles,
} from "../../../src/core/middlewares/auth.js";
import * as controller from "./notifications.controller.js";

const router = Router();
router.use(authenticate);

// Alert stok bukan data kasir: hanya Gudang dan Admin/Super Admin.
const stockRoles = requireRoles("GUDANG", "ADMIN", "SUPER_ADMIN");
router.get("/stock-alerts", stockRoles, controller.getStockAlerts);

export default router;
