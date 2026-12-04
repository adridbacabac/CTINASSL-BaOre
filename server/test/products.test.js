import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app.js";
import { AUTH_COOKIE_NAME, signAuthToken } from "../src/auth/session.js";
import { Product } from "../src/models/Product.js";
import { StockMovement } from "../src/models/StockMovement.js";
import { User } from "../src/models/User.js";
import { removeProductImage } from "../src/services/productImages.js";

const testUri = "mongodb://127.0.0.1:27017/baore_cosmetics_test?replicaSet=rs0";
if (new URL(testUri).pathname.replace(/^\//, "") !== "baore_cosmetics_test") {
  throw new Error("Refusing to use a database other than baore_cosmetics_test.");
}

const env = {
  nodeEnv: "test",
  clientOrigin: "http://localhost:5173",
  jwtSecret: "test-only-jwt-secret-that-is-long-enough",
  jwtExpiresInSeconds: 3600,
  jwtMaxAgeMs: 3600 * 1000,
  loginRateLimit: { windowMs: 15 * 60 * 1000, limit: 1000 },
  bcryptCost: 4,
};

const app = createApp(env);
let admin;
let employee;
let lipstick;
let blush;

const PRODUCT_FIELDS = [
  "archivedAt", "batches", "brand", "category", "createdAt", "id", "imageUrl", "isArchived", "name", "price", "quantity", "reorderPoint", "shade", "sku", "stockStatus", "updatedAt",
].sort();

const newProduct = {
  name: "  Glow Serum  ",
  category: "Skincare",
  sku: " SKN-100 ",
  brand: "Ba'Oré",
  shade: "Clear",
  quantity: 12,
  batchCode: "SKN-100-OPEN-01",
  expiryDate: "2027-10-31",
  price: 549.5,
};

function assertDatabase() {
  if (mongoose.connection.name !== "baore_cosmetics_test") {
    throw new Error(`Refusing to use database ${mongoose.connection.name}`);
  }
}

function cookieFor(user) {
  return `${AUTH_COOKIE_NAME}=${signAuthToken(user._id, env, user.sessionVersion ?? 0)}`;
}

function assertSafe(response) {
  const body = JSON.stringify(response.body);
  assert.equal(body.includes("passwordHash"), false);
  assert.equal(body.includes("__v"), false);
  assert.equal(body.includes("\"_id\""), false);
}

async function resetDatabase() {
  assertDatabase();
  await mongoose.connection.dropDatabase();
  await Promise.all([User.createIndexes(), Product.createIndexes(), StockMovement.createIndexes()]);
  [admin, employee] = await User.create([
    {
      name: "Admin One",
      email: "admin@baore.com",
      username: "admin",
      passwordHash: await bcrypt.hash("test-only-admin-password", 4),
      role: "admin",
    },
    {
      name: "User One",
      email: "user@baore.com",
      username: "employee",
      passwordHash: await bcrypt.hash("test-only-employee-password", 4),
      role: "user",
    },
  ]);
  [lipstick, blush] = await Product.create([
    { name: "Velvet Matte Lipstick", category: "Lips", sku: "LIP-001", quantity: 28, price: 399, shade: "Rosewood" },
    { name: "Cloud Nine Blush", category: "Cheeks", sku: "CHK-003", quantity: 4, price: 349, shade: "Soft Peach" },
  ]);
}

async function rejectAllMovementInserts() {
  await mongoose.connection.db.command({
    collMod: "stockMovements",
    validator: { $expr: { $eq: [1, 0] } },
    validationAction: "error",
  });
}

describe("product API", { concurrency: 1 }, () => {
  before(async () => {
    mongoose.set("autoCreate", false);
    mongoose.set("autoIndex", false);
    await mongoose.connect(testUri, { serverSelectionTimeoutMS: 8000, autoCreate: false, autoIndex: false });
    assertDatabase();
  });

  beforeEach(resetDatabase);

  after(async () => {
    assertDatabase();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  describe("authentication and authorization", () => {
    test("rejects unauthenticated requests on every endpoint", async () => {
      const id = String(lipstick._id);
      const responses = await Promise.all([
        request(app).get("/api/products"),
        request(app).get("/api/products/summary"),
        request(app).get(`/api/products/${id}`),
        request(app).post("/api/products").send(newProduct),
        request(app).patch(`/api/products/${id}`).send({ name: "Changed" }),
        request(app).post(`/api/products/${id}/archive`),
        request(app).post(`/api/products/${id}/restore`),
        request(app).delete(`/api/products/${id}`),
      ]);
      for (const response of responses) {
        assert.equal(response.status, 401);
        assert.deepEqual(response.body, { error: "Authentication required." });
      }
      assert.equal(await Product.countDocuments(), 2);
    });

    test("employees cannot create, edit, or delete products", async () => {
      const cookie = cookieFor(employee);
      const id = String(lipstick._id);
      const responses = await Promise.all([
        request(app).post("/api/products").set("Cookie", cookie).send(newProduct),
        request(app).patch(`/api/products/${id}`).set("Cookie", cookie).send({ name: "Changed" }),
        request(app).patch(`/api/products/${id}`).set("Cookie", cookie).send({ quantity: 999 }),
        request(app).post(`/api/products/${id}/archive`).set("Cookie", cookie),
        request(app).post(`/api/products/${id}/restore`).set("Cookie", cookie),
        request(app).delete(`/api/products/${id}`).set("Cookie", cookie),
      ]);
      for (const response of responses) {
        assert.equal(response.status, 403);
        assert.deepEqual(response.body, { error: "You do not have access to this action." });
      }
      const stored = await Product.findById(lipstick._id);
      assert.equal(stored.name, "Velvet Matte Lipstick");
      assert.equal(stored.quantity, 28);
      assert.equal(await Product.countDocuments(), 2);
      assert.equal(await StockMovement.countDocuments(), 0);
    });
  });

  describe("retrieval", () => {
    test("admins and employees can list products with derived stock status", async () => {
      for (const user of [admin, employee]) {
        const response = await request(app).get("/api/products").set("Cookie", cookieFor(user));
        assert.equal(response.status, 200);
        assert.equal(response.body.products.length, 2);
        assert.deepEqual(Object.keys(response.body.products[0]).sort(), PRODUCT_FIELDS);
        assert.deepEqual(response.body.products.map((product) => product.sku), ["CHK-003", "LIP-001"]);
        assert.deepEqual(response.body.products.map((product) => product.stockStatus), ["low_stock", "in_stock"]);
        assert.deepEqual(response.body.products.map((product) => product.reorderPoint), [5, 5]);
        assert.equal(response.body.products[0].brand, "Ba'Oré");
        assertSafe(response);
      }
    });

    test("derives low-stock status from each SKU's reorder point", async () => {
      await Product.updateOne({ _id: lipstick._id }, { $set: { reorderPoint: 30 } });
      await Product.updateOne({ _id: blush._id }, { $set: { reorderPoint: 3 } });
      const response = await request(app).get("/api/products").set("Cookie", cookieFor(admin));
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.products.map((product) => product.reorderPoint), [3, 30]);
      assert.deepEqual(response.body.products.map((product) => product.stockStatus), ["in_stock", "low_stock"]);
    });

    test("filters by search text and category", async () => {
      const cookie = cookieFor(employee);
      const bySearch = await request(app).get("/api/products").query({ search: "rose" }).set("Cookie", cookie);
      assert.deepEqual(bySearch.body.products.map((product) => product.sku), ["LIP-001"]);
      const bySku = await request(app).get("/api/products").query({ search: "chk-" }).set("Cookie", cookie);
      assert.deepEqual(bySku.body.products.map((product) => product.sku), ["CHK-003"]);
      const regexText = await request(app).get("/api/products").query({ search: ".*" }).set("Cookie", cookie);
      assert.equal(regexText.body.products.length, 0);
      const byCategory = await request(app).get("/api/products").query({ category: "Cheeks" }).set("Cookie", cookie);
      assert.deepEqual(byCategory.body.products.map((product) => product.sku), ["CHK-003"]);

      const badCategory = await request(app).get("/api/products").query({ category: "Hair" }).set("Cookie", cookie);
      assert.equal(badCategory.status, 400);
      assert.match(badCategory.body.error, /Category must be one of/);
      const unknownQuery = await request(app).get("/api/products").query({ sort: "price" }).set("Cookie", cookie);
      assert.equal(unknownQuery.status, 400);
      assert.equal(unknownQuery.body.error, "Invalid request.");
    });

    test("filters by expiry using only batches that still hold stock", async () => {
      const day = 86_400_000;
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      const at = (offsetDays) => new Date(today.getTime() + offsetDays * day);
      await Product.updateOne({ _id: lipstick._id }, { $set: { batches: [
        { batchCode: "OLD", expiryDate: at(-3), quantity: 2 },
        { batchCode: "NEW", expiryDate: at(400), quantity: 26 },
      ] } });
      await Product.updateOne({ _id: blush._id }, { $set: { batches: [
        { batchCode: "SOON", expiryDate: at(30), quantity: 4 },
      ] } });
      await Product.create({
        name: "Lash Muse Mascara", category: "Eyes", sku: "EYE-004", quantity: 5, price: 429, shade: "Jet Black",
        batches: [{ batchCode: "EYE-004-OPEN-01", expiryDate: at(31), quantity: 5 }],
      });

      const cookie = cookieFor(employee);
      const skus = async (expiry) => {
        const response = await request(app).get("/api/products").query({ expiry }).set("Cookie", cookie);
        assert.equal(response.status, 200, expiry);
        return response.body.products.map((product) => product.sku).sort();
      };
      assert.deepEqual(await skus("expired"), ["LIP-001"]);
      assert.deepEqual(await skus("expiring_soon"), ["CHK-003"]);
      assert.deepEqual(await skus("attention"), ["CHK-003", "LIP-001"]);

      const combined = await request(app).get("/api/products")
        .query({ expiry: "attention", stockStatus: "low_stock" }).set("Cookie", cookie);
      assert.deepEqual(combined.body.products.map((product) => product.sku), ["CHK-003"]);
      assert.equal(combined.body.pagination.totalItems, 1);

      const bad = await request(app).get("/api/products").query({ expiry: "soon" }).set("Cookie", cookie);
      assert.equal(bad.status, 400);
      assert.match(bad.body.error, /Expiry filter/);
    });

    test("filters shade families by exact product name for paged detail views", async () => {
      await Product.create([
        { name: "Velvet Matte Lipstick", category: "Lips", sku: "LIP-002", shade: "Ruby", quantity: 3, price: 399 },
        { name: "Velvet Matte Lipstick Extra", category: "Lips", sku: "LIP-004", shade: "Rose", quantity: 2, price: 399 },
      ]);
      const cookie = cookieFor(employee);
      const family = await request(app).get("/api/products")
        .query({ family: "velvet matte lipstick", pageSize: 25 }).set("Cookie", cookie);
      assert.equal(family.status, 200);
      assert.deepEqual(family.body.products.map((product) => product.sku), ["LIP-002", "LIP-001"]);
      assert.equal(family.body.pagination.totalItems, 2);
      const partialName = await request(app).get("/api/products")
        .query({ family: "Velvet Matte" }).set("Cookie", cookie);
      assert.equal(partialName.body.pagination.totalItems, 0);
    });

    test("paginates products, clamps an out-of-range page, and rejects invalid page parameters", async () => {
      await Product.insertMany(Array.from({ length: 25 }, (_, index) => ({
        name: `Lipstick Shade ${index + 2}`,
        category: "Lips",
        sku: `LIP-${String(index + 2).padStart(3, "0")}`,
        shade: `Shade ${index + 2}`,
        quantity: 1,
        price: 399,
      })));
      const cookie = cookieFor(admin);
      const first = await request(app).get("/api/products").query({ page: 1, pageSize: 25 }).set("Cookie", cookie);
      const second = await request(app).get("/api/products").query({ page: 2, pageSize: 25 }).set("Cookie", cookie);
      assert.equal(first.status, 200);
      assert.equal(first.body.products.length, 25);
      assert.deepEqual(first.body.pagination, { page: 1, pageSize: 25, totalItems: 27, totalPages: 2 });
      assert.equal(second.body.products.length, 2);
      assert.equal(second.body.pagination.page, 2);
      assert.equal(new Set([...first.body.products, ...second.body.products].map((product) => product.id)).size, 27);

      const clamped = await request(app).get("/api/products").query({ page: 99, pageSize: 25 }).set("Cookie", cookie);
      assert.equal(clamped.status, 200);
      assert.equal(clamped.body.pagination.page, 2);
      const invalid = await request(app).get("/api/products").query({ page: 0 }).set("Cookie", cookie);
      assert.equal(invalid.status, 400);
      const tooLarge = await request(app).get("/api/products").query({ page: 1000001 }).set("Cookie", cookie);
      assert.equal(tooLarge.status, 400);
      const invalidPageSize = await request(app).get("/api/products").query({ pageSize: 200 }).set("Cookie", cookie);
      assert.equal(invalidPageSize.status, 400);
    });

    test("summarizes the active catalogue and suggests unused SKUs including archived identifiers", async () => {
      const cookie = cookieFor(admin);
      await Product.updateOne({ _id: lipstick._id }, { $set: { quantity: 2, reorderPoint: 3 } });
      await Product.updateOne({ _id: blush._id }, { $set: { archivedAt: new Date() } });
      const response = await request(app).get("/api/products/summary").set("Cookie", cookie);
      assert.equal(response.status, 200);
      assert.equal(response.body.summary.productCount, 1);
      assert.equal(response.body.summary.totalUnits, 2);
      assert.equal(response.body.summary.lowStockCount, 1);
      assert.equal(response.body.summary.restockCount, 1);
      assert.equal(response.body.summary.nextSkus.Lips, "LIP-002");
      assert.equal(response.body.summary.nextSkus.Cheeks, "CHK-004");
      assert.deepEqual(Object.keys(response.body.summary).includes("_id"), false);
      assertSafe(response);
    });

    test("archives are hidden from active lists and restricted to admins", async () => {
    const adminCookie = cookieFor(admin);
    const employeeCookie = cookieFor(employee);
    await Product.updateOne(
      { _id: blush._id },
      { $set: { batches: [{ batchCode: "LOT-A", expiryDate: new Date("2027-12-31T00:00:00.000Z"), quantity: 2 }] } },
    );
    const archived = await request(app).post(`/api/products/${blush._id}/archive`).set("Cookie", adminCookie);
    assert.equal(archived.status, 200);
    assert.equal(archived.body.product.isArchived, true);
    assert.ok(archived.body.product.archivedAt);
    assert.equal(archived.body.product.quantity, 4);
    assert.deepEqual(archived.body.product.batches, [{ batchCode: "LOT-A", expiryDate: "2027-12-31", quantity: 2 }]);

    const active = await request(app).get("/api/products").set("Cookie", adminCookie);
    assert.deepEqual(active.body.products.map((product) => product.sku), ["LIP-001"]);
    const archives = await request(app).get("/api/products").query({ archived: "true" }).set("Cookie", adminCookie);
    assert.deepEqual(archives.body.products.map((product) => product.sku), ["CHK-003"]);
    const denied = await request(app).get("/api/products").query({ archived: "true" }).set("Cookie", employeeCookie);
    assert.equal(denied.status, 403);

    const cannotEdit = await request(app).patch(`/api/products/${blush._id}`).set("Cookie", adminCookie).send({ price: 99 });
    assert.equal(cannotEdit.status, 409);
    const restored = await request(app).post(`/api/products/${blush._id}/restore`).set("Cookie", adminCookie);
    assert.equal(restored.status, 200);
    assert.equal(restored.body.product.isArchived, false);
    assert.equal(restored.body.product.archivedAt, null);
    assert.equal(restored.body.product.quantity, 4);
    assert.deepEqual(restored.body.product.batches, [{ batchCode: "LOT-A", expiryDate: "2027-12-31", quantity: 2 }]);
    assert.equal((await request(app).get("/api/products").set("Cookie", adminCookie)).body.products.length, 2);
    });

    test("admins and employees can retrieve one product", async () => {
      for (const user of [admin, employee]) {
        const response = await request(app).get(`/api/products/${blush._id}`).set("Cookie", cookieFor(user));
        assert.equal(response.status, 200);
        assert.equal(response.body.product.id, String(blush._id));
        assert.equal(response.body.product.sku, "CHK-003");
        assert.equal(response.body.product.quantity, 4);
        assert.equal(response.body.product.stockStatus, "low_stock");
        assert.deepEqual(Object.keys(response.body.product).sort(), PRODUCT_FIELDS);
        assertSafe(response);
      }
    });

    test("missing products return 404 and invalid ids return 400", async () => {
      const cookie = cookieFor(employee);
      const missing = await request(app).get(`/api/products/${new mongoose.Types.ObjectId()}`).set("Cookie", cookie);
      assert.equal(missing.status, 404);
      assert.deepEqual(missing.body, { error: "Product not found." });
      const invalid = await request(app).get("/api/products/not-an-id").set("Cookie", cookie);
      assert.equal(invalid.status, 400);
      assert.deepEqual(invalid.body, { error: "Invalid product id." });
    });
  });

  describe("creation", () => {
    test("admin creates a product with normalized fields and an opening stock movement", async () => {
      const response = await request(app).post("/api/products").set("Cookie", cookieFor(admin)).send(newProduct);
      assert.equal(response.status, 201, JSON.stringify(response.body));
      const { product } = response.body;
      assert.equal(product.name, "Glow Serum");
      assert.equal(product.sku, "SKN-100");
      assert.equal(product.category, "Skincare");
      assert.equal(product.quantity, 12);
      assert.equal(product.reorderPoint, 5);
      assert.equal(product.price, 549.5);
      assert.equal(product.stockStatus, "in_stock");
      assert.deepEqual(product.batches, [{ batchCode: "SKN-100-OPEN-01", expiryDate: "2027-10-31", quantity: 12 }]);
      assertSafe(response);

      const movements = await StockMovement.find({ productId: product.id }).lean();
      assert.equal(movements.length, 1);
      const [movement] = movements;
      assert.equal(movement.type, "restock");
      assert.equal(movement.note, "Opening stock");
      assert.equal(movement.quantity, 12);
      assert.equal(movement.quantityBefore, 0);
      assert.equal(movement.quantityAfter, 12);
      assert.deepEqual(movement.batchAllocations.map((allocation) => ({
        batchCode: allocation.batchCode,
        expiryDate: allocation.expiryDate.toISOString().slice(0, 10),
        quantity: allocation.quantity,
      })), [{ batchCode: "SKN-100-OPEN-01", expiryDate: "2027-10-31", quantity: 12 }]);
      assert.equal(movement.productName, "Glow Serum");
      assert.equal(movement.sku, "SKN-100");
      assert.equal(String(movement.userId), String(admin._id));
      assert.equal(movement.direction, undefined);
    });

    test("uploads a validated product image and serves it to inventory clients", async () => {
      const image = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=",
        "base64",
      );
      let imageUrl;
      try {
        const response = await request(app).post("/api/products")
          .set("Cookie", cookieFor(admin))
          .field("product", JSON.stringify({ ...newProduct, sku: "SKN-103", batchCode: "SKN-103-OPEN-01" }))
          .attach("image", image, { filename: "serum.png", contentType: "image/png" });
        assert.equal(response.status, 201, JSON.stringify(response.body));
        imageUrl = response.body.product.imageUrl;
        assert.match(imageUrl, /^\/uploads\/products\/[a-f0-9-]+\.png$/);

        const served = await request(app).get(imageUrl);
        assert.equal(served.status, 200);
        assert.match(served.headers["content-type"], /image\/png/);
        assert.equal(served.headers["cross-origin-resource-policy"], "cross-origin");
        assert.deepEqual(served.body, image);

        const replacement = await request(app).patch(`/api/products/${response.body.product.id}`)
          .set("Cookie", cookieFor(admin))
          .field("product", JSON.stringify({}))
          .attach("image", image, { filename: "replacement.png", contentType: "image/png" });
        assert.equal(replacement.status, 200, JSON.stringify(replacement.body));
        assert.notEqual(replacement.body.product.imageUrl, imageUrl);
        assert.equal((await request(app).get(imageUrl)).status, 404);
        imageUrl = replacement.body.product.imageUrl;
        const replacementServed = await request(app).get(imageUrl);
        assert.equal(replacementServed.status, 200);
        assert.deepEqual(replacementServed.body, image);

        const invalid = await request(app).post("/api/products")
          .set("Cookie", cookieFor(admin))
          .field("product", JSON.stringify({ ...newProduct, sku: "SKN-104", batchCode: "SKN-104-OPEN-01" }))
          .attach("image", Buffer.from("not an image"), { filename: "fake.png", contentType: "image/png" });
        assert.equal(invalid.status, 415);
        assert.equal(await Product.countDocuments({ sku: "SKN-104" }), 0);
      } finally {
        if (imageUrl) await removeProductImage(imageUrl);
      }
    });

    test("locks brand to Ba'Oré and skips the movement for zero or omitted quantity", async () => {
      const cookie = cookieFor(admin);
      const zero = await request(app).post("/api/products").set("Cookie", cookie)
        .send({ name: "Brush Set", category: "Tools & Brushes", sku: "TAB-001", shade: "Natural", quantity: 0, price: 1299.99 });
      assert.equal(zero.status, 201);
      assert.equal(zero.body.product.brand, "Ba'Oré");
      assert.equal(zero.body.product.shade, "Natural");
      assert.equal(zero.body.product.stockStatus, "out_of_stock");

      const omitted = await request(app).post("/api/products").set("Cookie", cookie)
        .send({ name: "Sponge", category: "Tools & Brushes", sku: "TAB-002", shade: "Ivory Soft", price: 99 });
      assert.equal(omitted.status, 201);
      assert.equal(omitted.body.product.quantity, 0);
      assert.equal(omitted.body.product.brand, "Ba'Oré");
      assert.equal(await StockMovement.countDocuments(), 0);
    });

    test("accepts a per-SKU reorder point on create", async () => {
      const response = await request(app).post("/api/products").set("Cookie", cookieFor(admin))
        .send({ ...newProduct, sku: "SKN-101", batchCode: "SKN-101-OPEN-01", quantity: 12, reorderPoint: 15 });
      assert.equal(response.status, 201);
      assert.equal(response.body.product.reorderPoint, 15);
      assert.equal(response.body.product.stockStatus, "low_stock");

      const noLowStockBand = await request(app).post("/api/products").set("Cookie", cookieFor(admin))
        .send({ ...newProduct, sku: "SKN-102", batchCode: "SKN-102-OPEN-01", quantity: 12, reorderPoint: 0 });
      assert.equal(noLowStockBand.status, 201);
      assert.equal(noLowStockBand.body.product.stockStatus, "in_stock");
    });

    test("rejects invalid input without writing", async () => {
      const cookie = cookieFor(admin);
      const cases = [
        [{ ...newProduct, name: undefined }, "Product name is required."],
        [{ ...newProduct, name: "   " }, "Product name is required."],
        [{ ...newProduct, name: "." }, /3 letters/],
        [{ ...newProduct, name: "Ab" }, /3 letters/],
        [{ ...newProduct, shade: undefined }, /Shade \/ color/],
        [{ ...newProduct, shade: "." }, /3 letters/],
        [{ ...newProduct, sku: undefined }, "SKU is required."],
        [{ ...newProduct, sku: "  " }, "SKU is required."],
        [{ ...newProduct, sku: "SKN100" }, /SKU must look like/],
        [{ ...newProduct, sku: "SKN-1" }, /SKU must look like/],
        [{ ...newProduct, sku: "SKN-1234" }, /SKU must look like/],
        [{ ...newProduct, sku: "skn-100" }, /SKU must look like/],
        [{ ...newProduct, sku: "FAC-100" }, /prefix must match/],
        [{ ...newProduct, brand: "Other Brand" }, /Ba'Oré/],
        [{ ...newProduct, category: undefined }, /Category must be one of/],
        [{ ...newProduct, category: "Hair" }, /Category must be one of/],
        [{ ...newProduct, price: undefined }, /Price must be/],
        [{ ...newProduct, quantity: -1 }, /Quantity must be a whole number/],
        [{ ...newProduct, quantity: 1.5 }, /Quantity must be a whole number/],
        [{ ...newProduct, quantity: "5" }, /Quantity must be a whole number/],
        [{ ...newProduct, quantity: 1e20 }, /Quantity must be a whole number/],
        [{ ...newProduct, quantity: 100_000 }, /Quantity must be a whole number/],
        [{ ...newProduct, batchCode: undefined }, /Batch \/ lot code is required for opening stock/],
        [{ ...newProduct, batchCode: "OPEN-001" }, /must look like SKN-100-OPEN-01/],
        [{ ...newProduct, batchCode: "SKN-100-OPEN-1" }, /must look like SKN-100-OPEN-01/],
        [{ ...newProduct, batchCode: "skn-100-OPEN-01" }, /must look like/],
        [{ ...newProduct, batchCode: "SKN-100-OPEN-001" }, /must look like/],
        [{ ...newProduct, batchCode: "FAC-002-OPEN-01" }, /must look like SKN-100-OPEN-01/],
        [{ ...newProduct, expiryDate: undefined }, /Expiry date is required for opening stock/],
        [{ ...newProduct, expiryDate: "2051-01-01" }, /from 2025 to 2050/],
        [{ ...newProduct, expiryDate: "2024-12-31" }, /from 2025 to 2050/],
        [{ ...newProduct, reorderPoint: -1 }, /Reorder point must be a whole number/],
        [{ ...newProduct, reorderPoint: 1.5 }, /Reorder point must be a whole number/],
        [{ ...newProduct, reorderPoint: "5" }, /Reorder point must be a whole number/],
        [{ ...newProduct, reorderPoint: 100_000 }, /Reorder point must be a whole number/],
        [{ ...newProduct, price: -1 }, /Price must be/],
        [{ ...newProduct, price: 10.999 }, /Price must be/],
        [{ ...newProduct, price: "10" }, /Price must be/],
        [{ ...newProduct, price: 10_000.01 }, /Price must be/],
        [{ ...newProduct, stockStatus: "in_stock" }, "Invalid request."],
        [{ ...newProduct, _id: String(new mongoose.Types.ObjectId()) }, "Invalid request."],
      ];
      for (const [body, message] of cases) {
        const response = await request(app).post("/api/products").set("Cookie", cookie).send(body);
        assert.equal(response.status, 400, JSON.stringify(body));
        if (message instanceof RegExp) assert.match(response.body.error, message);
        else assert.equal(response.body.error, message);
      }
      const atCeiling = await request(app).post("/api/products").set("Cookie", cookie)
        .send({ ...newProduct, sku: "SKN-999", price: 10_000, quantity: 0, batchCode: undefined, expiryDate: undefined });
      assert.equal(atCeiling.status, 201);
      assert.equal(atCeiling.body.product.price, 10_000);
      await Product.deleteOne({ sku: "SKN-999" });

      const array = await request(app).post("/api/products").set("Cookie", cookie).send([newProduct]);
      assert.equal(array.status, 400);
      const malformed = await request(app).post("/api/products").set("Cookie", cookie)
        .set("Content-Type", "application/json").send("{bad json");
      assert.equal(malformed.status, 400);
      assert.equal(await Product.countDocuments(), 2);
      assert.equal(await StockMovement.countDocuments(), 0);
    });

    test("duplicate SKUs return 409", async () => {
      const response = await request(app).post("/api/products").set("Cookie", cookieFor(admin))
        .send({ ...newProduct, category: "Lips", sku: "LIP-001", batchCode: "LIP-001-OPEN-01", shade: "Rosewood" });
      assert.equal(response.status, 409);
      assert.deepEqual(response.body, { error: "That SKU is already in use." });
      assert.equal(await Product.countDocuments({ sku: "LIP-001" }), 1);
      assert.equal(await StockMovement.countDocuments(), 0);
    });

    test("concurrent creates with the same SKU leave one product and one movement", async () => {
      const cookie = cookieFor(admin);
      const responses = await Promise.all([1, 2, 3].map(() => (
        request(app).post("/api/products").set("Cookie", cookie).send(newProduct)
      )));
      assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409, 409]);
      assert.equal(await Product.countDocuments({ sku: "SKN-100" }), 1);
      assert.equal(await StockMovement.countDocuments({ sku: "SKN-100" }), 1);
    });

    test("a failed opening movement rolls back the product", async () => {
      await rejectAllMovementInserts();
      const cookie = cookieFor(admin);
      const failed = await request(app).post("/api/products").set("Cookie", cookie).send(newProduct);
      assert.equal(failed.status, 500);
      assert.deepEqual(failed.body, { error: "Internal server error" });
      assert.equal(await Product.countDocuments({ sku: "SKN-100" }), 0);
      assert.equal(await StockMovement.countDocuments(), 0);

      const zero = await request(app).post("/api/products").set("Cookie", cookie)
        .send({ ...newProduct, quantity: 0, batchCode: undefined, expiryDate: undefined });
      assert.equal(zero.status, 201);
      assert.equal(await Product.countDocuments({ sku: "SKN-100" }), 1);
    });
  });

  describe("editing", () => {
    test("admin edits permitted fields without touching quantity", async () => {
      const response = await request(app).patch(`/api/products/${lipstick._id}`).set("Cookie", cookieFor(admin))
        .send({ name: " Velvet Lipstick ", category: "Lips", sku: "LIP-010", shade: "Ruby", price: 425.75, reorderPoint: 30 });
      assert.equal(response.status, 200);
      assert.equal(response.body.product.name, "Velvet Lipstick");
      assert.equal(response.body.product.sku, "LIP-010");
      assert.equal(response.body.product.brand, "Ba'Oré");
      assert.equal(response.body.product.shade, "Ruby");
      assert.equal(response.body.product.price, 425.75);
      assert.equal(response.body.product.reorderPoint, 30);
      assert.equal(response.body.product.quantity, 28);
      assert.equal(response.body.product.stockStatus, "low_stock");
      assertSafe(response);
      const stored = await Product.findById(lipstick._id);
      assert.equal(stored.quantity, 28);
      assert.equal(stored.reorderPoint, 30);
      assert.ok(stored.updatedAt >= lipstick.updatedAt);
      assert.equal(await StockMovement.countDocuments(), 0);
    });

    test("rejects quantity edits instead of applying or ignoring them", async () => {
      const cookie = cookieFor(admin);
      for (const body of [{ quantity: 999 }, { name: "Renamed", quantity: 28 }, { quantity: null }]) {
        const response = await request(app).patch(`/api/products/${lipstick._id}`).set("Cookie", cookie).send(body);
        assert.equal(response.status, 400);
        assert.deepEqual(response.body, { error: "Quantity cannot be edited here. Record a stock movement to change it." });
      }
      const stored = await Product.findById(lipstick._id);
      assert.equal(stored.quantity, 28);
      assert.equal(stored.name, "Velvet Matte Lipstick");
    });

    test("rejects duplicate SKUs, missing products, bad ids, and invalid values", async () => {
      const cookie = cookieFor(admin);
      const duplicate = await request(app).patch(`/api/products/${lipstick._id}`).set("Cookie", cookie).send({ sku: "CHK-003" });
      assert.equal(duplicate.status, 400);
      assert.match(duplicate.body.error, /prefix must match/);

      const taken = await request(app).patch(`/api/products/${lipstick._id}`).set("Cookie", cookie)
        .send({ category: "Cheeks", sku: "CHK-003" });
      assert.equal(taken.status, 409);
      assert.deepEqual(taken.body, { error: "That SKU is already in use." });

      const sameSku = await request(app).patch(`/api/products/${lipstick._id}`).set("Cookie", cookie).send({ sku: "LIP-001" });
      assert.equal(sameSku.status, 200);

      const checks = [
        [`/api/products/${new mongoose.Types.ObjectId()}`, { name: "Valid Name" }, 404, "Product not found."],
        ["/api/products/not-an-id", { name: "Valid Name" }, 400, "Invalid product id."],
        [`/api/products/${lipstick._id}`, {}, 400, "Send at least one field to update."],
        [`/api/products/${lipstick._id}`, { name: "" }, 400, "Product name is required."],
        [`/api/products/${lipstick._id}`, { name: "." }, 400, /3 letters/],
        [`/api/products/${lipstick._id}`, { brand: "Other" }, 400, /Ba'Oré/],
        [`/api/products/${lipstick._id}`, { category: "Hair" }, 400, /Category must be one of/],
        [`/api/products/${lipstick._id}`, { category: "Face" }, 400, /prefix must match/],
        [`/api/products/${lipstick._id}`, { price: -5 }, 400, /Price must be/],
        [`/api/products/${lipstick._id}`, { price: 1.234 }, 400, /Price must be/],
        [`/api/products/${lipstick._id}`, { price: 10_000.01 }, 400, /Price must be/],
        [`/api/products/${lipstick._id}`, { reorderPoint: -1 }, 400, /Reorder point must be/],
        [`/api/products/${lipstick._id}`, { reorderPoint: 1.5 }, 400, /Reorder point must be/],
        [`/api/products/${lipstick._id}`, { reorderPoint: 100_000 }, 400, /Reorder point must be/],
        [`/api/products/${lipstick._id}`, { stockStatus: "out_of_stock" }, 400, "Invalid request."],
      ];
      for (const [path, body, status, message] of checks) {
        const response = await request(app).patch(path).set("Cookie", cookie).send(body);
        assert.equal(response.status, status, `${path} ${JSON.stringify(body)}`);
        if (message instanceof RegExp) assert.match(response.body.error, message);
        else assert.equal(response.body.error, message);
      }
      const stored = await Product.findById(lipstick._id);
      assert.equal(stored.price, 399);
      assert.equal(stored.category, "Lips");
    });
  });

  describe("archive and restore", () => {
    test("delete endpoint archives instead of permanently removing a product", async () => {
      const cookie = cookieFor(admin);
      const deleted = await request(app).delete(`/api/products/${blush._id}`).set("Cookie", cookie);
      assert.equal(deleted.status, 200);
      assert.equal(deleted.body.product.isArchived, true);
      assert.notEqual(await Product.exists({ _id: blush._id }), null);

      const lookup = await request(app).get(`/api/products/${blush._id}`).set("Cookie", cookie);
      assert.equal(lookup.status, 200);
      assert.equal(lookup.body.product.isArchived, true);
      const again = await request(app).delete(`/api/products/${blush._id}`).set("Cookie", cookie);
      assert.equal(again.status, 200);
      const invalid = await request(app).delete("/api/products/not-an-id").set("Cookie", cookie);
      assert.equal(invalid.status, 400);
    });

    test("deleting a product keeps its movement history and snapshots", async () => {
      const cookie = cookieFor(admin);
      const created = await request(app).post("/api/products").set("Cookie", cookie).send(newProduct);
      const id = created.body.product.id;
      const renamed = await request(app).patch(`/api/products/${id}`).set("Cookie", cookie).send({ name: "Renamed Serum", sku: "SKN-200" });
      assert.equal(renamed.status, 200);

      const deleted = await request(app).delete(`/api/products/${id}`).set("Cookie", cookie);
      assert.equal(deleted.status, 200);
      assert.notEqual(await Product.exists({ _id: id }), null);
      assert.equal(deleted.body.product.isArchived, true);

      const movements = await StockMovement.find({ productId: id }).lean();
      assert.equal(movements.length, 1);
      assert.equal(movements[0].productName, "Glow Serum");
      assert.equal(movements[0].sku, "SKN-100");
      assert.equal(movements[0].quantityBefore, 0);
      assert.equal(movements[0].quantityAfter, 12);
    });
  });
});
