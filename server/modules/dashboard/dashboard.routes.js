import { Router } from "express";
import { authenticate, managerOnly } from "../../../src/core/middlewares/auth.js";
import * as controller from "./dashboard.controller.js";

const router = Router();
router.use(authenticate);

// Semua role boleh membaca metrik dan konfigurasi (dibatasi per role di service).
router.get("/metrics", controller.getMetrics);
router.get("/config", controller.getConfig);

// Pengaturan dashboard hanya untuk Admin / Super Admin.
router.get("/roles", managerOnly, controller.getRoles);
router.post("/config", managerOnly, controller.postConfig);

export default router;
