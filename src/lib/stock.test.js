import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { lowStockProducts, needsRestockProducts } from "./stock.js";

function product(id, quantity, name = id) {
  return { id, name, quantity };
}

describe("restock helpers", () => {
  test("flags sold-out and low-stock products, emptiest first", () => {
    const items = [product("full", 20), product("edge", 5), product("mid", 2), product("sold", 0)];
    assert.deepEqual(needsRestockProducts(items).map((item) => item.id), ["sold", "mid", "edge"]);
  });

  test("keeps the low-stock band separate from sold out", () => {
    const items = [product("full", 20), product("edge", 5), product("sold", 0)];
    assert.deepEqual(lowStockProducts(items).map((item) => item.id), ["edge"]);
    assert.deepEqual(needsRestockProducts(items).map((item) => item.id), ["sold", "edge"]);
  });

  test("treats six units as healthy", () => {
    assert.deepEqual(needsRestockProducts([product("six", 6)]), []);
  });

  test("uses an independent reorder point for each SKU", () => {
    const items = [
      { ...product("large", 500), reorderPoint: 25 },
      { ...product("small", 4), reorderPoint: 10 },
    ];
    assert.deepEqual(lowStockProducts(items).map((item) => item.id), ["small"]);
    assert.deepEqual(needsRestockProducts(items).map((item) => item.id), ["small"]);
  });

  test("does not reorder or modify the catalogue", () => {
    const items = [product("full", 20), product("sold", 0), product("mid", 2)];
    const before = items.map((item) => item.id);
    needsRestockProducts(items);
    assert.deepEqual(items.map((item) => item.id), before);
  });
});
