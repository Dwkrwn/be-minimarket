import { fail, isManager, wrap } from "../../../src/core/utils/helpers.js";
import { validate } from "../../../src/core/utils/validation.js";
import * as service from "./dashboard.service.js";
import {
  dashboardConfigSchema,
  dashboardMetricsQuerySchema,
  dashboardRoleQuerySchema,
} from "./dashboard.validation.js";

export const getMetrics = wrap(async (req, res) => {
  const query = validate(dashboardMetricsQuerySchema, req.query);
  const data = await service.getMetrics(req.user, {
    dateFrom: query.date_from || null,
    dateTo: query.date_to || null,
  });
  res.json({ status: "success", data });
});

export const getRoles = wrap(async (_req, res) => {
  const data = await service.getRoles();
  res.json({ status: "success", data });
});

export const getConfig = wrap(async (req, res) => {
  const query = validate(dashboardRoleQuerySchema, req.query);
  const requestedRoleId = query.m_role_id || null;

  // Pengguna biasa hanya boleh melihat konfigurasi perannya sendiri.
  if (
    requestedRoleId &&
    requestedRoleId !== req.user?.role?.id &&
    !isManager(req.user)
  ) {
    fail(403, "Anda tidak dapat melihat konfigurasi peran lain");
  }

  const data = await service.getConfig(requestedRoleId);
  res.json({ status: "success", data });
});

export const postConfig = wrap(async (req, res) => {
  const payload = validate(dashboardConfigSchema, req.body);
  payload.m_role_id = payload.m_role_id || null;

  const data = await service.saveConfig(payload);
  res.json({
    status: "success",
    message: "Konfigurasi dashboard berhasil disimpan",
    data,
  });
});
