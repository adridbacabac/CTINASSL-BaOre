import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  apiAssetUrl,
  archiveProductRequest,
  createProductRequest,
  listAllProductsRequest,
  listMovementsRequest,
  listArchivedProductsRequest,
  listMyMovementsRequest,
  listProductsRequest,
  recordMovementRequest,
  restoreProductRequest,
  productSummaryRequest,
  updateProductRequest,
} from "./api.js";
import { visibleMovements } from "./accounts.js";
import { adminMovementTypes, employeeMovementTypes } from "./constants.js";
import {
  activityView,
  applyMovement,
  batchChoices,
  catalogView,
  createProductPayload,
  defaultBatchCode,
  expiryStatus,
  filterMovements,
  movementPayload,
  movementProductLabel,
  normalizeProduct,
  nextSkuForCategory,
  openingStockNeedsRefresh,
  partitionByAvailability,
  productsToCsv,
  removeProduct,
  shadesOfProduct,
  sortProducts,
  updateProductPayload,
  upsertProduct,
  validateMovementFields,
  validateProductFields,
} from "./products.js";
import { catalogueTotals, lowStockProducts, roleLabel, stockStatus } from "./stock.js";

/** The app shows the first field error; tests assert on that same string. */
const productFormError = (value, mode) => Object.values(validateProductFields(value, mode))[0] || "";
const movementFormError = (value, allowedTypes) => Object.values(validateMovementFields(value, allowedTypes))[0] || "";

function walkSources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walkSources(path);
    if (!/\.(js|jsx)$/.test(entry.name) || entry.name.endsWith(".test.js")) return [];
    return [path];
  });
}

function jsonResponse(status, payload) {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

function recorder(status, payload) {
  const calls = [];
  return {
    calls,
    dependencies: {
      env: {},
      fetchImpl: async (url, options) => {
        calls.push({ url, method: options.method, body: options.body, credentials: options.credentials, headers: options.headers });
        return jsonResponse(status, payload);
      },
    },
  };
}

function paged(payload, pagination = { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 }) {
  return { ...payload, pagination };
}

const lipstick = {
  id: "6740a1b2c3d4e5f678901234",
  name: "Velvet Matte Lipstick",
  category: "Lips",
  sku: "LIP-001",
  brand: "Ba'Oré",
  shade: "Rosewood",
  quantity: 28,
  reorderPoint: 5,
  price: 399,
  stockStatus: "in_stock",
  createdAt: "2026-11-21T00:00:00.000Z",
  updatedAt: "2026-11-21T00:00:00.000Z",
};

const form = {
  name: " Glow Serum ",
  category: "Skincare",
  sku: " SKN-100 ",
  brand: "Ba'Oré",
  shade: "Clear",
  quantity: "12",
  reorderPoint: "5",
  price: "549.50",
  batchCode: " SKN-100-OPEN-01 ",
  expiryDate: "2027-10-31",
};

describe("product and movement API client", () => {
  test("loads the product envelope with credentials and keeps the public id", async () => {
    const { calls, dependencies } = recorder(200, paged({ products: [lipstick] }));
    const result = await listProductsRequest({}, dependencies);
    assert.equal(result.ok, true);
    assert.equal(result.products[0].id, lipstick.id);
    assert.equal(result.products[0].reorderPoint, 5);
    assert.equal(calls[0].url, "http://127.0.0.1:5000/api/products?page=1&pageSize=25");
    assert.deepEqual(result.pagination, { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 });
    assert.equal(calls[0].credentials, "include");
    assert.equal(JSON.stringify(result).includes("_id"), false);
  });

  test("loads archived products and archives or restores without dropping product data", async () => {
    const archivedProduct = { ...lipstick, isArchived: true, archivedAt: "2026-11-29T00:00:00.000Z" };
    const archivedList = recorder(200, paged({ products: [archivedProduct] }));
    const listed = await listArchivedProductsRequest({}, archivedList.dependencies);
    assert.equal(listed.ok, true);
    assert.equal(listed.products[0].isArchived, true);
    assert.equal(archivedList.calls[0].url.endsWith("/api/products?page=1&pageSize=25&archived=true"), true);

    const archiveCall = recorder(200, { product: archivedProduct });
    const archived = await archiveProductRequest(lipstick.id, archiveCall.dependencies);
    assert.equal(archived.ok, true);
    assert.equal(archived.product.quantity, lipstick.quantity);
    assert.equal(archiveCall.calls[0].method, "POST");
    assert.equal(archiveCall.calls[0].url.endsWith(`/api/products/${lipstick.id}/archive`), true);

    const restoreCall = recorder(200, { product: { ...lipstick, isArchived: false, archivedAt: null } });
    const restored = await restoreProductRequest(lipstick.id, restoreCall.dependencies);
    assert.equal(restored.ok, true);
    assert.equal(restored.product.isArchived, false);
    assert.equal(restoreCall.calls[0].url.endsWith(`/api/products/${lipstick.id}/restore`), true);
  });

  test("creates with an opening quantity and edits without quantity", async () => {
    const create = recorder(201, { product: { ...lipstick, quantity: 12 } });
    const created = await createProductRequest(createProductPayload(form), create.dependencies);
    assert.equal(created.ok, true);
    assert.equal(create.calls[0].method, "POST");
    assert.deepEqual(JSON.parse(create.calls[0].body), {
      name: "Glow Serum",
      category: "Skincare",
      sku: "SKN-100",
      brand: "Ba'Oré",
      shade: "Clear",
      price: 549.5,
      quantity: 12,
      batchCode: "SKN-100-OPEN-01",
      expiryDate: "2027-10-31",
      reorderPoint: 5,
    });

    test("uploads product images as multipart without overriding the browser content type", async () => {
      const imageFile = new Blob([Buffer.from("png-image")], { type: "image/png" });
      const imageUrl = "/uploads/products/123e4567-e89b-12d3-a456-426614174000.png";
      const upload = recorder(201, { product: { ...lipstick, imageUrl } });
      const created = await createProductRequest({ ...createProductPayload(form), imageFile }, upload.dependencies);
      assert.equal(created.ok, true);
      assert.equal(created.product.imageUrl, imageUrl);
      assert.equal(upload.calls[0].body instanceof FormData, true);
      assert.deepEqual(JSON.parse(upload.calls[0].body.get("product")), createProductPayload(form));
      assert.equal(upload.calls[0].body.get("image").type, "image/png");
      assert.equal(upload.calls[0].headers, undefined);
      assert.equal(apiAssetUrl(imageUrl), `http://127.0.0.1:5000${imageUrl}`);
    });

    const changes = updateProductPayload({ ...form, name: "Glow Serum", quantity: "999", price: "399" }, lipstick);
    assert.equal(Object.hasOwn(changes, "quantity"), false);
    const update = recorder(200, { product: { ...lipstick, name: "Glow Serum", price: 399 } });
    const updated = await updateProductRequest(lipstick.id, changes, update.dependencies);
    assert.equal(updated.product.name, "Glow Serum");
    assert.equal(update.calls[0].method, "PATCH");
    assert.equal(update.calls[0].url.endsWith(`/api/products/${lipstick.id}`), true);
    assert.equal(update.calls[0].body.includes("quantity"), false);

    const replacementImage = new Blob([Buffer.from("replacement")], { type: "image/png" });
    const replacementUrl = "/uploads/products/223e4567-e89b-12d3-a456-426614174000.png";
    const imageUpdate = recorder(200, { product: { ...lipstick, imageUrl: replacementUrl } });
    const imageUpdated = await updateProductRequest(lipstick.id, { imageFile: replacementImage }, imageUpdate.dependencies);
    assert.equal(imageUpdated.product.imageUrl, replacementUrl);
    assert.equal(imageUpdate.calls[0].body instanceof FormData, true);
    assert.deepEqual(JSON.parse(imageUpdate.calls[0].body.get("product")), {});
    assert.equal(imageUpdate.calls[0].body.get("image").type, "image/png");

    const emptyOpening = createProductPayload({ ...form, quantity: "0", batchCode: "", expiryDate: "" });
    assert.equal(Object.hasOwn(emptyOpening, "batchCode"), false);
    assert.equal(Object.hasOwn(emptyOpening, "expiryDate"), false);

  });

  test("surfaces duplicate SKU, insufficient stock, and session errors", async () => {
    const duplicate = await createProductRequest({}, recorder(409, { error: "That SKU is already in use." }).dependencies);
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.error, "That SKU is already in use.");
    const short = await createProductRequest({}, recorder(400, { error: "Product name must be 120 characters or fewer." }).dependencies);
    assert.equal(short.error, "Product name must be 120 characters or fewer.");
    const missing = await updateProductRequest("gone", { name: "X" }, recorder(404, { error: "Product not found." }).dependencies);
    assert.equal(missing.status, 404);
    const denied = await archiveProductRequest(lipstick.id, recorder(403, { error: "You do not have access to this action." }).dependencies);
    assert.equal(denied.status, 403);
    const expired = await listProductsRequest({}, recorder(401, { error: "Authentication required." }).dependencies);
    assert.equal(expired.status, 401);
    const offline = await listProductsRequest({}, { env: {}, fetchImpl: async () => { throw new Error("offline"); } });
    assert.equal(offline.status, 0);
  });

  test("records stock movements and reads the role-specific lists", async () => {
    const movement = {
      id: "m1",
      productId: lipstick.id,
      productName: lipstick.name,
      sku: lipstick.sku,
      userId: "employee-id",
      type: "stock_out",
      quantity: 2,
      quantityBefore: 28,
      quantityAfter: 26,
      createdAt: "2026-11-21T01:00:00.000Z",
    };
    const recorded = recorder(201, { movement });
    const result = await recordMovementRequest(
      movementPayload({ type: "stock_out", quantity: "2", note: " Counter ", direction: "out" }, lipstick.id),
      recorded.dependencies,
    );
    assert.equal(result.ok, true);
    assert.equal(result.movement.quantityAfter, 26);
    assert.deepEqual(JSON.parse(recorded.calls[0].body), {
      productId: lipstick.id,
      type: "stock_out",
      quantity: 2,
      note: "Counter",
    });
    assert.equal(recorded.calls[0].credentials, "include");

    const stockIn = movementPayload({ type: "stock_in", quantity: "3", note: "", direction: "out", batchCode: " LIP-001-OPEN-01 ", expiryDate: "2027-01-31" }, lipstick.id);
    assert.deepEqual(stockIn, {
      productId: lipstick.id,
      type: "stock_in",
      quantity: 3,
      batchCode: "LIP-001-OPEN-01",
      expiryDate: "2027-01-31",
    });
    const adjustment = movementPayload({ type: "adjustment", quantity: "1", note: "", direction: "out" }, lipstick.id);
    assert.equal(adjustment.direction, "out");

    const insufficient = await recordMovementRequest({}, recorder(409, { error: "There is not enough stock for that movement." }).dependencies);
    assert.equal(insufficient.error, "There is not enough stock for that movement.");

    const all = await listMovementsRequest({}, recorder(200, paged({ movements: [movement] })).dependencies);
    assert.equal(all.movements[0].id, "m1");
    const mine = recorder(200, paged({ movements: [] }, { page: 1, pageSize: 25, totalItems: 0, totalPages: 0 }));
    const own = await listMyMovementsRequest({}, mine.dependencies);
    assert.deepEqual(own.movements, []);
    assert.equal(mine.calls[0].url.endsWith("/api/movements/mine?page=1&pageSize=25"), true);
    const forbidden = await listMovementsRequest({}, recorder(403, { error: "You do not have access to this action." }).dependencies);
    assert.equal(forbidden.status, 403);
  });

  test("normalizes store-wide dashboard summary separately from paged product data", async () => {
    const summary = {
      productCount: 1,
      totalUnits: 28,
      inventoryValue: 11172,
      lowStockCount: 0,
      outOfStockCount: 0,
      restockCount: 0,
      nextSkus: { Face: "FAC-001", Eyes: "EYE-001", Lips: "LIP-002", Cheeks: "CHK-001", "Tools & Brushes": "TAB-001", Skincare: "SKN-001" },
      recentProducts: [lipstick],
      restockProducts: [],
    };
    const { calls, dependencies } = recorder(200, { summary });
    const result = await productSummaryRequest(dependencies);
    assert.equal(result.ok, true);
    assert.equal(result.summary.productCount, 1);
    assert.equal(result.summary.nextSkus.Lips, "LIP-002");
    assert.equal(calls[0].url.endsWith("/api/products/summary"), true);
  });
});

describe("inventory form and state rules", () => {
  test("validates product fields the way the API does", () => {
    assert.equal(productFormError(form, "create"), "");
    assert.match(productFormError({ ...form, batchCode: "" }, "create"), /Batch \/ lot code is required/);
    assert.match(productFormError({ ...form, batchCode: "LOT-001" }, "create"), /must look like SKN-100-OPEN-01/);
    assert.match(productFormError({ ...form, batchCode: "SKN-100-OPEN-1" }, "create"), /must look like SKN-100-OPEN-01/);
    assert.match(productFormError({ ...form, batchCode: "FAC-002-OPEN-01" }, "create"), /must look like SKN-100-OPEN-01/);
    assert.match(productFormError({ ...form, expiryDate: "2051-01-01" }, "create"), /between 2025 and 2050/);
    assert.equal(productFormError({ ...form, quantity: "0", batchCode: "", expiryDate: "" }, "create"), "");
    assert.match(productFormError({ ...form, reorderPoint: "" }, "create"), /Reorder point must be a whole number/);
    assert.match(productFormError({ ...form, reorderPoint: "1.5" }, "create"), /Reorder point must be a whole number/);
    assert.match(productFormError({ ...form, reorderPoint: "100000" }, "create"), /Reorder point must be a whole number/);
    assert.match(productFormError({ ...form, name: "." }, "create"), /3 letters/);
    assert.match(productFormError({ ...form, name: "Ab" }, "create"), /3 letters/);
    assert.match(productFormError({ ...form, name: "n".repeat(121) }, "create"), /120 characters|3 letters/);
    assert.match(productFormError({ ...form, sku: "SKN100" }, "create"), /FAC-001/);
    assert.match(productFormError({ ...form, sku: "skn-100" }, "create"), /FAC-001/);
    assert.match(productFormError({ ...form, sku: "FAC-100" }, "create"), /prefix must match/);
    assert.match(productFormError({ ...form, shade: "." }, "create"), /3 letters/);
    assert.match(productFormError({ ...form, shade: "h".repeat(81) }, "create"), /3 letters|80 characters/);
    assert.equal(productFormError({ ...form, category: "Hair" }, "create"), "Choose one of the store categories.");
    assert.match(productFormError({ ...form, price: "10.999" }, "create"), /two decimal places|10,000/);
    assert.match(productFormError({ ...form, price: "-1" }, "create"), /0\.00|10,000/);
    assert.match(productFormError({ ...form, price: "10000.01" }, "create"), /10,000/);
    assert.equal(productFormError({ ...form, price: "10000" }, "create"), "");
    assert.equal(productFormError({ ...form, imageFile: { type: "image/png", size: 1024 } }, "create"), "");
    assert.match(productFormError({ ...form, imageFile: { type: "image/svg+xml", size: 1024 } }, "create"), /JPEG, PNG, or WebP/);
    assert.match(productFormError({ ...form, imageFile: { type: "image/png", size: 4 * 1024 * 1024 } }, "create"), /3 MB or smaller/);
    assert.equal(productFormError({ ...form, quantity: "1.5" }, "create"), "Opening quantity must be a whole number of 0 or more.");
    assert.match(productFormError({ ...form, quantity: "100000" }, "create"), /at most/);
    assert.equal(productFormError({ ...form, quantity: "" }, "edit"), "");
    for (const [category, sku] of [["Face", "FAC-001"], ["Lips", "LIP-023"], ["Cheeks", "CHK-105"], ["Eyes", "EYE-012"], ["Tools & Brushes", "TAB-001"], ["Skincare", "SKN-250"]]) {
      assert.equal(productFormError({ ...form, category, sku, batchCode: `${sku}-OPEN-01` }, "create"), "");
    }
  });

  test("sales, stock-outs, and adjustments must name a batch that exists on the product", () => {
    const product = {
      ...lipstick,
      quantity: 9,
      batches: [
        { batchCode: "LIP-001-OPEN-02", expiryDate: "2028-03-01", quantity: 3 },
        { batchCode: "LIP-001-OPEN-01", expiryDate: "2027-03-01", quantity: 4 },
        { batchCode: "LIP-001-OPEN-03", expiryDate: "2027-01-01", quantity: 0 },
      ],
    };
    const { batches, untrackedUnits } = batchChoices(product);
    assert.deepEqual(batches.map((batch) => batch.batchCode), ["LIP-001-OPEN-01", "LIP-001-OPEN-02"]);
    assert.equal(untrackedUnits, 2);
    assert.equal(defaultBatchCode("sale", product), "LIP-001-OPEN-01");
    assert.equal(defaultBatchCode("adjustment", product), "LIP-001-OPEN-01");
    assert.equal(defaultBatchCode("restock", product), "");

    const sale = { type: "sale", quantity: "2", note: "", direction: "out", batchCode: "LIP-001-OPEN-01", expiryDate: "" };
    const fieldsFor = (value) => validateMovementFields(value, adminMovementTypes, product);
    assert.deepEqual(fieldsFor(sale), {});
    assert.match(fieldsFor({ ...sale, batchCode: "NOPE" }).batchCode, /exists for this product/);
    assert.match(fieldsFor({ ...sale, batchCode: "LIP-001-OPEN-03" }).batchCode, /exists for this product/);
    assert.equal(fieldsFor({ ...sale, quantity: "5" }).quantity, "Batch LIP-001-OPEN-01 only has 4 unit(s).");
    assert.deepEqual(fieldsFor({ ...sale, batchCode: "", quantity: "2" }), {});
    assert.match(fieldsFor({ ...sale, batchCode: "", quantity: "3" }).quantity, /Only 2 unit/);
    const adjustIn = { ...sale, type: "adjustment", direction: "in", quantity: "50" };
    assert.deepEqual(fieldsFor(adjustIn), {});
    assert.match(fieldsFor({ ...adjustIn, batchCode: "" }).batchCode, /add the units to/);
    const stockOut = validateMovementFields({ ...sale, type: "stock_out", batchCode: "NOPE" }, employeeMovementTypes, product);
    assert.match(stockOut.batchCode, /exists for this product/);
    const restock = { type: "restock", quantity: "1", note: "", direction: "out", batchCode: "LIP-001-OPEN-01", expiryDate: "2027-04-01" };
    assert.match(fieldsFor(restock).expiryDate, /already expires on 2027-03-01/);
    assert.deepEqual(fieldsFor({ ...restock, expiryDate: "2027-03-01" }), {});
    assert.deepEqual(fieldsFor({ ...restock, batchCode: "LIP-001-OPEN-04" }), {});
    assert.match(fieldsFor({ ...restock, batchCode: "NEW-LOT" }).batchCode, /must look like LIP-001-OPEN-01/);
    assert.match(fieldsFor({ ...restock, batchCode: "FAC-002-OPEN-01" }).batchCode, /must look like LIP-001-OPEN-01/);

    assert.deepEqual(movementPayload(sale, product.id), { productId: product.id, type: "sale", quantity: 2, batchCode: "LIP-001-OPEN-01" });
    assert.deepEqual(
      movementPayload({ ...adjustIn, expiryDate: "2027-03-01" }, product.id),
      { productId: product.id, type: "adjustment", quantity: 50, batchCode: "LIP-001-OPEN-01", direction: "in" },
    );
    assert.equal("batchCode" in movementPayload({ ...sale, batchCode: "" }, product.id), false);
  });

  test("keeps edit payloads free of quantity and refreshes quantity only from a movement", () => {
    const editForm = { ...form, name: lipstick.name, category: lipstick.category, sku: lipstick.sku, brand: lipstick.brand, shade: lipstick.shade, reorderPoint: "5", price: String(lipstick.price), quantity: "1" };
    const edited = updateProductPayload(editForm, lipstick);
    assert.equal(edited, null);
    const changedReorderPoint = updateProductPayload({ ...editForm, reorderPoint: "25" }, lipstick);
    assert.deepEqual(changedReorderPoint, { reorderPoint: 25 });
    const imageFile = new Blob([Buffer.from("image")], { type: "image/png" });
    assert.deepEqual(updateProductPayload({ ...editForm, imageFile }, lipstick), { imageFile });
    const next = applyMovement([lipstick], { productId: lipstick.id, quantityAfter: 26 });
    assert.equal(next[0].quantity, 26);
    assert.equal(next[0].id, lipstick.id);
    assert.deepEqual(removeProduct(next, lipstick.id), []);
    const tracked = applyMovement(
      [{ ...lipstick, batches: [{ batchCode: "LOT-1", expiryDate: "2027-01-31", quantity: 3 }] }],
      {
        productId: lipstick.id,
        type: "sale",
        quantity: 2,
        quantityAfter: 26,
        batchAllocations: [{ batchCode: "LOT-1", expiryDate: "2027-01-31", quantity: 2 }],
      },
    );
    assert.deepEqual(tracked[0].batches, [{ batchCode: "LOT-1", expiryDate: "2027-01-31", quantity: 1 }]);
    const restocked = applyMovement(
      [lipstick],
      {
        productId: lipstick.id,
        type: "restock",
        quantity: 3,
        quantityAfter: 31,
        batchAllocations: [{ batchCode: "LOT-2", expiryDate: "2027-04-30", quantity: 3 }],
      },
    );
    assert.deepEqual(restocked[0].batches, [{ batchCode: "LOT-2", expiryDate: "2027-04-30", quantity: 3 }]);
    const original = [{ ...lipstick, batches: [{ batchCode: "LOT-1", expiryDate: "2027-01-31", quantity: 3 }] }];
    const adjustedIn = applyMovement(original, {
      productId: lipstick.id,
      type: "adjustment",
      direction: "in",
      quantity: 2,
      quantityAfter: 30,
      batchAllocations: [{ batchCode: "LOT-1", expiryDate: "2027-01-31", quantity: 2 }],
    });
    assert.equal(adjustedIn[0].batches[0].quantity, 5);
    assert.equal(original[0].batches[0].quantity, 3);
    const added = upsertProduct([], { ...lipstick, createdAt: "2026-11-21T02:00:00.000Z" });
    const older = upsertProduct(added, { ...lipstick, id: "older", createdAt: "2026-11-20T00:00:00.000Z" });
    assert.deepEqual(sortProducts(older).map((product) => product.id), [lipstick.id, "older"]);
  });

  test("restricts movement types by role and describes catalogue states", () => {
    assert.deepEqual(adminMovementTypes.map((type) => type.id), ["restock", "sale", "adjustment", "return"]);
    assert.deepEqual(employeeMovementTypes.map((type) => type.id), ["stock_out", "stock_in"]);
    assert.equal(movementFormError({ type: "restock", quantity: "1", note: "", direction: "out" }, employeeMovementTypes), "You do not have access to this action.");
    assert.equal(movementFormError({ type: "stock_out", quantity: "2", note: "", direction: "out" }, employeeMovementTypes), "");
    assert.equal(movementFormError({ type: "stock_out", quantity: "0", note: "", direction: "out" }, employeeMovementTypes), "Enter a whole number of units of 1 or more.");
    assert.match(movementFormError({ type: "stock_out", quantity: "100000", note: "", direction: "out" }, employeeMovementTypes), /at most/);
    assert.equal(movementFormError({ type: "stock_in", quantity: "2", batchCode: "", expiryDate: "", note: "" }, employeeMovementTypes), "Batch / lot code is required for stock-in.");
    assert.match(movementFormError({ type: "stock_in", quantity: "2", batchCode: "LOT-1", expiryDate: "2027-02-28", note: "" }, employeeMovementTypes), /must look like LIP-001-OPEN-01/);
    assert.match(movementFormError({ type: "stock_in", quantity: "2", batchCode: "LIP-001-OPEN-01", expiryDate: "2027-02-30", note: "" }, employeeMovementTypes), /valid expiry date/);
    assert.match(movementFormError({ type: "stock_in", quantity: "2", batchCode: "LIP-001-OPEN-01", expiryDate: "2051-01-01", note: "" }, employeeMovementTypes), /between 2025 and 2050/);
    assert.equal(movementFormError({ type: "stock_in", quantity: "2", batchCode: "LIP-001-OPEN-01", expiryDate: "2027-02-28", note: "" }, employeeMovementTypes), "");
    assert.match(movementFormError({ type: "stock_out", quantity: "1", note: "n".repeat(501), direction: "out" }, employeeMovementTypes), /Note must be/);
    assert.equal(movementFormError({ type: "adjustment", quantity: "1", note: "", direction: "sideways" }, adminMovementTypes), "Direction must be in or out for an adjustment.");
    assert.equal(catalogView("loading", []), "loading");
    assert.equal(catalogView("idle", []), "loading");
    assert.equal(catalogView("error", []), "error");
    assert.equal(catalogView("ready", []), "empty");
    assert.equal(catalogView("ready", [lipstick]), "ready");
  });

  test("frontend source no longer persists products, movements, accounts, or tokens", () => {
    const srcDir = join(dirname(fileURLToPath(import.meta.url)), "..");
    const sources = walkSources(srcDir);
    assert.equal(sources.some((file) => file.endsWith("storage.js")), false);
    assert.equal(sources.some((file) => file.endsWith("starterData.js")), false);
    const retired = ["baore-session", "baore-users", "baore-items", "baore-movements"];
    const storageFiles = [];
    for (const file of sources) {
      const source = readFileSync(file, "utf8");
      if (source.includes("localStorage") || source.includes("sessionStorage")) storageFiles.push(file);
      assert.equal(source.includes("sessionStorage"), false, file);
      for (const key of retired) {
        assert.equal(source.includes(`localStorage.setItem("${key}"`), false, file);
        assert.equal(source.includes(`localStorage.getItem("${key}"`), false, file);
      }
    }
    assert.deepEqual(storageFiles.map((file) => file.replaceAll("\\", "/")).filter((file) => file.endsWith("src/state/AppState.jsx")).length, 1);
    assert.equal(storageFiles.length, 1);
    const appState = readFileSync(join(srcDir, "state", "AppState.jsx"), "utf8");
    for (const key of retired) {
      assert.equal(appState.includes(`localStorage.removeItem("${key}")`), true);
    }
    assert.equal(appState.includes("localStorage.setItem"), false);
    assert.equal(appState.includes("localStorage.getItem"), false);
    assert.equal(appState.includes("Date.now()"), false);
    assert.equal(appState.includes("openingStockNeedsRefresh"), true);
    assert.equal(appState.includes("productSummary"), true);
    const api = readFileSync(join(srcDir, "lib", "api.js"), "utf8");
    assert.equal(api.includes("localStorage"), false);
    assert.equal(api.includes("sessionStorage"), false);
    assert.match(api, /rememberSession\(status, user = null\)/);
    const activity = readFileSync(join(srcDir, "components", "pages", "ActivityPage.jsx"), "utf8");
    const dashboard = readFileSync(join(srcDir, "components", "pages", "DashboardPage.jsx"), "utf8");
    assert.equal(activity.includes("movementProductLabel"), true);
    assert.equal(activity.includes("product?.name"), false);
    assert.equal(dashboard.includes("product?.name"), false);
    assert.equal(dashboard.includes("productSummary.lowStockCount"), true);
    assert.equal(dashboard.includes("isAdmin ? lowStockCount"), false);
    assert.equal(dashboard.includes('className="stats-grid cols-5"'), true);
    assert.equal(dashboard.includes("productSummary.inventoryValue"), true);
    assert.equal(dashboard.includes("productSummary.outOfStockCount"), true);
    assert.equal(appState.includes("lowStockProducts"), false);
    assert.equal(appState.includes("quantity) <= LOW_STOCK"), false);
    const inventory = readFileSync(join(srcDir, "components", "pages", "InventoryPage.jsx"), "utf8");
    for (const summary of ["Products listed", "Total units", "Low stock alerts", "Inventory value"]) {
      assert.equal(inventory.includes(summary), false);
    }
  });

  test("derives dashboard totals and keeps movement snapshots after rename or delete", () => {
    const soldOut = { ...lipstick, id: "sold", quantity: 0, price: 10 };
    const low = { ...lipstick, id: "low", quantity: 5, price: 2.5 };
    const totals = catalogueTotals([lipstick, soldOut, low]);
    assert.equal(totals.productCount, 3);
    assert.equal(totals.totalUnits, 33);
    assert.equal(totals.inventoryValue, 28 * 399 + 12.5);
    assert.equal(totals.lowStock, 1);
    assert.equal(totals.outOfStock, 1);
    assert.equal(totals.inStock, 1);
    const shelf = [
      soldOut,
      { ...lipstick, id: "one", quantity: 1 },
      low,
      { ...lipstick, id: "six", quantity: 6 },
    ];
    assert.deepEqual(lowStockProducts(shelf).map((product) => product.quantity), [1, 5]);
    assert.equal(catalogueTotals(shelf).lowStock, lowStockProducts(shelf).length);
    assert.equal(catalogueTotals(shelf).outOfStock, 1);
    assert.equal(catalogueTotals(shelf).inStock, 1);
    assert.equal(stockStatus(0).label, "Out of stock");
    assert.notEqual(stockStatus(0).label, "Low stock");
    assert.deepEqual(catalogueTotals([]), {
      productCount: 0,
      totalUnits: 0,
      inventoryValue: 0,
      lowStock: 0,
      outOfStock: 0,
      inStock: 0,
    });
    assert.equal(catalogView("ready", []), "empty");
    assert.equal(roleLabel("user"), "Employee");
    assert.equal(roleLabel("admin"), "Admin");
    assert.equal(stockStatus(0).label, "Out of stock");
    assert.equal(stockStatus(1).label, "Low stock");
    assert.equal(stockStatus(5).label, "Low stock");
    assert.equal(stockStatus(6).label, "In stock");

    const movement = {
      id: "m1",
      productId: lipstick.id,
      productName: lipstick.name,
      sku: lipstick.sku,
      userId: "employee-id",
      type: "stock_out",
      quantity: 2,
      quantityAfter: 26,
    };
    const renamed = upsertProduct([lipstick], { ...lipstick, name: "Renamed Lipstick", sku: "LIP-999" });
    assert.equal(renamed[0].name, "Renamed Lipstick");
    assert.deepEqual(movementProductLabel(movement), { name: lipstick.name, sku: lipstick.sku });
    assert.equal(removeProduct(renamed, lipstick.id).length, 0);
    assert.equal(movementProductLabel(movement).name, lipstick.name);
    assert.equal(movementProductLabel({ productName: "  ", sku: "" }).name, "Removed product");

    const afterMovement = applyMovement([lipstick], movement);
    assert.equal(catalogueTotals(afterMovement).totalUnits, 26);
    assert.equal(catalogueTotals(afterMovement).inventoryValue, 26 * 399);
    const repriced = upsertProduct(afterMovement, { ...afterMovement[0], price: 10 });
    assert.equal(catalogueTotals(repriced).inventoryValue, 260);
    const withArchived = catalogueTotals([...shelf, { ...lipstick, id: "archived", isArchived: true, quantity: 500, price: 500 }]);
    assert.equal(withArchived.productCount, 4);
    assert.equal(withArchived.totalUnits, shelf.reduce((total, product) => total + product.quantity, 0));
    assert.equal(withArchived.lowStock, 2);
    assert.equal(lowStockProducts([...shelf, { ...low, id: "archived-low", isArchived: true }]).length, 2);

    const employee = { id: "employee-id", username: "employee", role: "user" };
    const other = { ...movement, id: "m2", userId: "admin-id", productName: "Other shelf name" };
    assert.deepEqual(visibleMovements([movement, other], employee, "user").map((item) => item.id), ["m1"]);
    assert.equal(visibleMovements([movement, other], { id: "admin-id", role: "admin" }, "admin").length, 2);

    assert.equal(activityView("idle", []), "loading");
    assert.equal(activityView("loading", []), "loading");
    assert.equal(activityView("error", [movement]), "error");
    assert.equal(activityView("ready", []), "empty");
    assert.equal(activityView("ready", [movement]), "ready");
    assert.equal(openingStockNeedsRefresh({ quantity: 12 }), true);
    assert.equal(openingStockNeedsRefresh({ quantity: 0 }), false);
    assert.equal(catalogView("error", []), "error");
  });
});

describe("shade and shelf helpers", () => {
  const ruby = { ...lipstick, id: "ruby", sku: "LIP-009", shade: "Ruby Kiss", quantity: 2 };
  const plum = { ...lipstick, id: "plum", sku: "LIP-010", shade: "Plum Noir", quantity: 18 };
  const mascara = {
    ...lipstick,
    id: "mascara",
    name: "Lash Muse Mascara",
    category: "Eyes",
    sku: "EYE-004",
    shade: "Jet Black",
    quantity: 0,
  };

  test("lists the shades of one product, emptiest first", () => {
    const shades = shadesOfProduct([plum, lipstick, ruby, mascara], lipstick);
    assert.deepEqual(shades.map((item) => item.id), ["ruby", "plum", lipstick.id]);
  });

  test("does not mix products or treat a blank name as a family", () => {
    assert.deepEqual(shadesOfProduct([mascara], lipstick), []);
    assert.deepEqual(shadesOfProduct([lipstick], { name: "   " }), []);
    assert.deepEqual(shadesOfProduct([lipstick], null), []);
  });

  test("splits the shelf into sellable and sold-out products", () => {
    const { available, outOfStock } = partitionByAvailability([lipstick, mascara, ruby]);
    assert.deepEqual(available.map((item) => item.id), [lipstick.id, "ruby"]);
    assert.deepEqual(outOfStock.map((item) => item.id), ["mascara"]);
  });

  test("suggests the next free SKU for a category", () => {
    assert.equal(nextSkuForCategory([lipstick], "Lips"), "LIP-002");
    assert.equal(nextSkuForCategory([lipstick, plum], "Lips"), "LIP-011");
    assert.equal(nextSkuForCategory([mascara], "Eyes"), "EYE-005");
    assert.equal(nextSkuForCategory([], "Cheeks"), "CHK-001");
  });

  test("returns no suggestion when the category is full or unknown", () => {
    assert.equal(nextSkuForCategory([{ ...lipstick, sku: "LIP-999" }], "Lips"), "");
    assert.equal(nextSkuForCategory([lipstick], "Hair"), "");
  });
});

describe("reorder point API compatibility", () => {
  test("defaults missing legacy values and rejects invalid configured values", () => {
    assert.equal(normalizeProduct({ ...lipstick, reorderPoint: undefined }).reorderPoint, 5);
    assert.equal(normalizeProduct({ ...lipstick, imageUrl: undefined }).imageUrl, null);
    assert.equal(normalizeProduct({ ...lipstick, imageUrl: "/uploads/products/123e4567-e89b-12d3-a456-426614174000.png" }).imageUrl, "/uploads/products/123e4567-e89b-12d3-a456-426614174000.png");
    assert.equal(normalizeProduct({ ...lipstick, imageUrl: "https://example.com/image.png" }), null);
    assert.equal(normalizeProduct({ ...lipstick, reorderPoint: 10 }).reorderPoint, 10);
    assert.equal(normalizeProduct({ ...lipstick, reorderPoint: -1 }), null);
    assert.equal(normalizeProduct({ ...lipstick, reorderPoint: 1.5 }), null);
  });
});

describe("export and activity search", () => {
  test("exports a CSV with a header and escaped cells", () => {
    const csv = productsToCsv([{ ...lipstick, name: 'Velvet, "Matte"' }]);
    const [header, row] = csv.split("\r\n");
    assert.equal(header, "SKU,Product,Category,Shade,Brand,Price (PHP),Quantity,Reorder point,Stock status");
    assert.equal(row, 'LIP-001,"Velvet, ""Matte""",Lips,Rosewood,Ba\'Oré,399.00,28,5,In stock');
  });

  test("counts expired and expiring-soon units from batches with stock", () => {
    const now = new Date("2026-12-01T15:00:00.000Z");
    const status = expiryStatus([
      { batchCode: "A", expiryDate: "2026-11-30", quantity: 2 },
      { batchCode: "B", expiryDate: "2026-12-01", quantity: 3 },
      { batchCode: "C", expiryDate: "2026-12-31", quantity: 4 },
      { batchCode: "D", expiryDate: "2027-01-01", quantity: 5 },
      { batchCode: "E", expiryDate: "2026-01-01", quantity: 0 },
    ], now);
    assert.deepEqual(status, { expiredUnits: 2, expiringSoonUnits: 7, nextExpiryDate: "2026-11-30" });
    assert.deepEqual(expiryStatus([], now), { expiredUnits: 0, expiringSoonUnits: 0, nextExpiryDate: null });
    assert.deepEqual(expiryStatus(undefined, now), { expiredUnits: 0, expiringSoonUnits: 0, nextExpiryDate: null });
  });

  test("neutralizes cells that a spreadsheet would run as formulas", () => {
    const row = productsToCsv([{ ...lipstick, name: "=HYPERLINK(\"x\")", shade: "+1", brand: "@SUM(A1)", sku: "-2" }]).split("\r\n")[1];
    assert.equal(row.startsWith("'-2,"), true);
    assert.equal(row.includes('"\'=HYPERLINK(""x"")"'), true);
    assert.equal(row.includes(",'+1,"), true);
    assert.equal(row.includes(",'@SUM(A1),"), true);
    assert.equal(productsToCsv([lipstick]).split("\r\n")[1].startsWith("LIP-001,"), true);
  });

  test("exports every page of filtered products", async () => {
    const calls = [];
    const pages = [
      { products: [lipstick], pagination: { page: 1, pageSize: 100, totalItems: 2, totalPages: 2 } },
      { products: [{ ...lipstick, id: "6740a1b2c3d4e5f678901235", sku: "LIP-002" }], pagination: { page: 2, pageSize: 100, totalItems: 2, totalPages: 2 } },
    ];
    const dependencies = {
      env: {},
      fetchImpl: async (url) => {
        calls.push(url);
        return jsonResponse(200, pages[calls.length - 1]);
      },
    };
    const result = await listAllProductsRequest({ category: "Lips" }, {}, dependencies);
    assert.equal(result.ok, true);
    assert.deepEqual(result.products.map((product) => product.sku), ["LIP-001", "LIP-002"]);
    assert.equal(calls.length, 2);
    assert.match(calls[0], /page=1&pageSize=100&category=Lips|category=Lips.*pageSize=100/);
    assert.match(calls[1], /page=2/);
  });

  test("labels the stock state in the export", () => {
    const rows = productsToCsv([{ ...lipstick, quantity: 0 }, { ...lipstick, quantity: 3 }, lipstick]).split("\r\n").slice(1);
    assert.deepEqual(rows.map((row) => row.split(",").at(-1)), ["Out of stock", "Low stock", "In stock"]);
  });

  test("uses each SKU's reorder point for status and exported rows", () => {
    const below = { ...lipstick, quantity: 15, reorderPoint: 20 };
    const above = { ...lipstick, id: "sku-two", quantity: 15, reorderPoint: 10 };
    assert.equal(stockStatus(below.quantity, below.reorderPoint).label, "Low stock");
    assert.equal(stockStatus(above.quantity, above.reorderPoint).label, "In stock");
    assert.deepEqual(lowStockProducts([below, above]).map((product) => product.id), [lipstick.id]);
    assert.equal(productsToCsv([below]).split("\r\n")[1].split(",").at(-2), "20");
  });

  test("searches the activity log by product, SKU, type, or note", () => {
    const log = [
      { productName: "Velvet Matte Lipstick", sku: "LIP-001", type: "sale", note: "Counter sale" },
      { productName: "Lash Muse Mascara", sku: "EYE-004", type: "restock", note: "New shipment" },
    ];
    assert.deepEqual(filterMovements(log, "velvet").map((movement) => movement.sku), ["LIP-001"]);
    assert.deepEqual(filterMovements(log, "eye-004").map((movement) => movement.sku), ["EYE-004"]);
    assert.deepEqual(filterMovements(log, "restock").map((movement) => movement.sku), ["EYE-004"]);
    assert.deepEqual(filterMovements(log, "shipment").map((movement) => movement.sku), ["EYE-004"]);
  });

  test("keeps the whole log when the search box is empty", () => {
    const log = [{ productName: "Velvet Matte Lipstick", sku: "LIP-001", type: "sale" }];
    assert.equal(filterMovements(log, "").length, 1);
    assert.equal(filterMovements(log, "   ").length, 1);
    assert.equal(filterMovements(log, undefined).length, 1);
  });
});
