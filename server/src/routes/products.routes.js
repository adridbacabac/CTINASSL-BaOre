import { Router } from "express";
import { productsController } from "../controllers/products.controller.js";
import { asyncHandler } from "../http/errors.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireAdmin, requireAdminOrUser } from "../middleware/requireRole.js";
import { productImageUpload } from "../middleware/productImageUpload.js";

export function createProductsRouter(env) {
  const router = Router();
  router.use(requireAuth(env));

  router.get("/summary", requireAdminOrUser, asyncHandler(productsController.summary));
  router.get("/", requireAdminOrUser, asyncHandler(productsController.list));
  router.get("/:id", requireAdminOrUser, asyncHandler(productsController.get));
  router.post("/", requireAdmin, productImageUpload, asyncHandler(productsController.create));
  router.patch("/:id", requireAdmin, productImageUpload, asyncHandler(productsController.update));
  router.post("/:id/archive", requireAdmin, asyncHandler(productsController.archive));
  router.post("/:id/restore", requireAdmin, asyncHandler(productsController.restore));
  router.delete("/:id", requireAdmin, asyncHandler(productsController.remove));

  return router;
}
