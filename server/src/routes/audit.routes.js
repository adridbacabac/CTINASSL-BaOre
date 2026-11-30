import { Router } from "express";
import { createAuditController } from "../controllers/audit.controller.js";
import { asyncHandler } from "../http/errors.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireAdmin } from "../middleware/requireRole.js";

export function createAuditRouter(env) {
  const router = Router();
  const controller = createAuditController();
  router.use(requireAuth(env), requireAdmin);
  router.get("/", asyncHandler(controller.list));
  return router;
}
