import assert from "node:assert/strict";
import mongoose from "mongoose";
import { after, describe, test } from "node:test";
import { ensureIndexes } from "../src/config/indexes.js";
import { Product } from "../src/models/Product.js";
import { User } from "../src/models/User.js";

const testUri = "mongodb://127.0.0.1:27017/baore_cosmetics_test?replicaSet=rs0";
if (new URL(testUri).pathname.replace(/^\//, "") !== "baore_cosmetics_test") {
  throw new Error("Refusing to use a database other than baore_cosmetics_test.");
}

describe("index initialization", { concurrency: 1 }, () => {
  after(async () => {
    if (mongoose.connection.readyState !== 0) {
      if (mongoose.connection.name === "baore_cosmetics_test") {
        await mongoose.connection.dropDatabase();
      }
      await mongoose.disconnect();
    }
  });

  test("ensureIndexes creates unique SKU and username indexes on a fresh database", async () => {
    mongoose.set("autoCreate", false);
    mongoose.set("autoIndex", false);
    await mongoose.connect(testUri, { serverSelectionTimeoutMS: 8000, autoCreate: false, autoIndex: false });
    assert.equal(mongoose.connection.name, "baore_cosmetics_test");
    await mongoose.connection.dropDatabase();

    await ensureIndexes();

    const productIndexes = await Product.collection.indexes();
    const userIndexes = await User.collection.indexes();
    assert.ok(productIndexes.some((index) => index.key?.sku === 1 && index.unique === true));
    assert.ok(userIndexes.some((index) => index.key?.username === 1 && index.unique === true));
    assert.ok(userIndexes.some((index) => index.key?.email === 1 && index.unique === true));

    await ensureIndexes();
  });
});
