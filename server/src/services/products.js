import { HttpError } from "../http/errors.js";
import {
  CATEGORIES,
  DEFAULT_REORDER_POINT,
  EXPIRY_WARNING_DAYS,
  MAX_PRODUCT_PRICE,
  MAX_PRODUCT_QUANTITY,
  OPENING_STOCK_NOTE,
  PRODUCT_BRAND,
  SKU_PREFIX_BY_CATEGORY,
} from "../models/constants.js";
import { Product, deriveStockStatus } from "../models/Product.js";
import { StockMovement } from "../models/StockMovement.js";
import {
  batchCodeFormatMessage,
  batchCodeMatchesSku,
  BRAND_MESSAGE,
  SKU_CATEGORY_MESSAGE,
  skuMatchesCategory,
} from "../validation/fieldRules.js";
import { paginationFor } from "../http/pagination.js";
import { runTransaction } from "./transaction.js";
import { removeProductImage, storeProductImage } from "./productImages.js";

const NOT_FOUND = "Product not found.";
const DUPLICATE_SKU = "That SKU is already in use.";
const QUANTITY_EDIT_MESSAGE = "Quantity cannot be edited here. Record a stock movement to change it.";
const ARCHIVED_PRODUCT = "Archived products must be restored before they can be edited or have stock changed.";

function isoDate(value) {
  return value instanceof Date ? value.toISOString() : null;
}

export function productProfile(product) {
  const reorderPoint = Number.isInteger(product.reorderPoint) ? product.reorderPoint : DEFAULT_REORDER_POINT;
  const batches = (product.batches ?? []).filter((batch) => batch.quantity > 0).map((batch) => ({
    batchCode: batch.batchCode,
    expiryDate: isoDate(batch.expiryDate)?.slice(0, 10) ?? null,
    quantity: batch.quantity,
  }));
  return {
    id: String(product._id),
    name: product.name,
    category: product.category,
    sku: product.sku,
    brand: product.brand,
    shade: product.shade,
    imageUrl: product.imageUrl ?? null,
    quantity: product.quantity,
    reorderPoint,
    batches,
    isArchived: Boolean(product.archivedAt),
    archivedAt: isoDate(product.archivedAt),
    price: product.price,
    stockStatus: deriveStockStatus(product.quantity, reorderPoint),
    createdAt: isoDate(product.createdAt),
    updatedAt: isoDate(product.updatedAt),
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function rethrowDuplicate(task) {
  try {
    return await task();
  } catch (error) {
    if (error?.code === 11000) throw new HttpError(409, DUPLICATE_SKU);
    throw error;
  }
}

async function assertSkuAvailable(sku, exceptId, session) {
  const filter = exceptId ? { sku, _id: { $ne: exceptId } } : { sku };
  const query = Product.exists(filter);
  if (session) query.session(session);
  if (await query) throw new HttpError(409, DUPLICATE_SKU);
}

/**
 * Batch filter for the expiry view. Only batches that still hold stock count, and dates
 * compare at UTC midnight because expiry dates are stored as date-only UTC values.
 */
export function expiryBatchFilter(expiry, now = new Date()) {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const warningEnd = new Date(today.getTime() + EXPIRY_WARNING_DAYS * 86_400_000);
  const ranges = {
    expired: { $lt: today },
    expiring_soon: { $gte: today, $lte: warningEnd },
    attention: { $lte: warningEnd },
  };
  return { $elemMatch: { quantity: { $gt: 0 }, expiryDate: ranges[expiry] } };
}

export async function listProducts({ search, family, category, stockStatus, expiry, archived = "false", page = 1, pageSize = 25 } = {}) {
  const filter = { archivedAt: archived === "true" ? { $ne: null } : null };
  if (category) filter.category = category;
  if (family) filter.name = new RegExp(`^${escapeRegex(family)}$`, "i");
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: pattern }, { sku: pattern }, { category: pattern }, { shade: pattern }];
  }
  if (stockStatus) {
    const reorderPoint = { $ifNull: ["$reorderPoint", DEFAULT_REORDER_POINT] };
    const statusExpressions = {
      out_of_stock: { $lte: ["$quantity", 0] },
      low_stock: { $and: [{ $gt: ["$quantity", 0] }, { $lte: ["$quantity", reorderPoint] }] },
      in_stock: { $gt: ["$quantity", reorderPoint] },
    };
    filter.$expr = statusExpressions[stockStatus];
  }
  if (expiry) filter.batches = expiryBatchFilter(expiry);
  const totalItems = await Product.countDocuments(filter);
  const pagination = paginationFor(page, pageSize, totalItems);
  const sort = family ? { quantity: 1, createdAt: -1, _id: -1 } : { createdAt: -1, _id: -1 };
  const products = await Product.find(filter)
    .sort(sort)
    .skip((pagination.page - 1) * pageSize)
    .limit(pageSize);
  return { products: products.map(productProfile), pagination };
}

export async function getProductSummary() {
  const activeFilter = { archivedAt: null };
  const [totals] = await Product.aggregate([
    { $match: activeFilter },
    {
      $group: {
        _id: null,
        productCount: { $sum: 1 },
        totalUnits: { $sum: "$quantity" },
        inventoryValue: { $sum: { $multiply: ["$quantity", "$price"] } },
        lowStockCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $gt: ["$quantity", 0] },
                  { $lte: ["$quantity", { $ifNull: ["$reorderPoint", DEFAULT_REORDER_POINT] }] },
                ],
              },
              1,
              0,
            ],
          },
        },
        outOfStockCount: { $sum: { $cond: [{ $lte: ["$quantity", 0] }, 1, 0] } },
      },
    },
  ]);
  const [restockProducts, recentProducts, skuGroups] = await Promise.all([
    Product.find({
      ...activeFilter,
      $expr: { $lte: ["$quantity", { $ifNull: ["$reorderPoint", DEFAULT_REORDER_POINT] }] },
    }).sort({ quantity: 1, name: 1, _id: 1 }).limit(4),
    Product.find(activeFilter).sort({ createdAt: -1, _id: -1 }).limit(5),
    Product.aggregate([
      {
        $group: {
          _id: "$category",
          highestSkuNumber: {
            $max: { $toInt: { $substrBytes: ["$sku", 4, 3] } },
          },
        },
      },
    ]),
  ]);
  const summary = totals ? {
    productCount: totals.productCount,
    totalUnits: totals.totalUnits,
    inventoryValue: totals.inventoryValue,
    lowStockCount: totals.lowStockCount,
    outOfStockCount: totals.outOfStockCount,
  } : {
    productCount: 0,
    totalUnits: 0,
    inventoryValue: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  };
  const highestByCategory = new Map(skuGroups.map((group) => [group._id, group.highestSkuNumber]));
  const nextSkus = Object.fromEntries(CATEGORIES.map((category) => {
    const next = (highestByCategory.get(category) ?? 0) + 1;
    return [category, next <= 999 ? `${SKU_PREFIX_BY_CATEGORY[category]}-${String(next).padStart(3, "0")}` : ""];
  }));
  return {
    ...summary,
    restockCount: summary.lowStockCount + summary.outOfStockCount,
    nextSkus,
    restockProducts: restockProducts.map(productProfile),
    recentProducts: recentProducts.map(productProfile),
  };
}

export async function getProduct(id) {
  const product = await Product.findById(id);
  if (!product) throw new HttpError(404, NOT_FOUND);
  return productProfile(product);
}

export async function createProduct(input, { actorId, imageFile }) {
  if (input.quantity > MAX_PRODUCT_QUANTITY) {
    throw new HttpError(400, `Quantity must be at most ${MAX_PRODUCT_QUANTITY}.`);
  }
  if (input.price > MAX_PRODUCT_PRICE) {
    throw new HttpError(400, `Price must be at most ${MAX_PRODUCT_PRICE}.`);
  }
  if (input.brand !== undefined && input.brand !== PRODUCT_BRAND) {
    throw new HttpError(400, BRAND_MESSAGE);
  }
  if (!skuMatchesCategory(input.sku, input.category)) {
    throw new HttpError(400, SKU_CATEGORY_MESSAGE);
  }
  if (input.quantity > 0 && !batchCodeMatchesSku(input.batchCode, input.sku)) {
    throw new HttpError(400, batchCodeFormatMessage(input.sku));
  }
  const { batchCode, expiryDate, ...productInput } = input;
  const openingBatch = input.quantity > 0
    ? { batchCode, expiryDate: new Date(`${expiryDate}T00:00:00.000Z`), quantity: input.quantity }
    : null;
  const record = {
    ...productInput,
    brand: PRODUCT_BRAND,
    imageUrl: imageFile ? await storeProductImage(imageFile) : null,
    ...(openingBatch ? { batches: [openingBatch] } : {}),
  };
  try {
    return await rethrowDuplicate(() => runTransaction(async (session) => {
      await assertSkuAvailable(record.sku, null, session);
      const [product] = await Product.create([record], { session, ordered: true });
      if (product.quantity > 0) {
        await StockMovement.create([{
          productId: product._id,
          userId: actorId,
          type: "restock",
          quantity: product.quantity,
          note: OPENING_STOCK_NOTE,
          quantityBefore: 0,
          quantityAfter: product.quantity,
          productName: product.name,
          sku: product.sku,
          batchAllocations: openingBatch
            ? [{ batchCode: openingBatch.batchCode, expiryDate: openingBatch.expiryDate, quantity: openingBatch.quantity }]
            : [],
        }], { session, ordered: true });
      }
      return productProfile(product);
    }));
  } catch (error) {
    if (record.imageUrl) {
      try {
        await removeProductImage(record.imageUrl);
      } catch (cleanupError) {
        console.error(`Could not remove failed product image ${record.imageUrl}: ${cleanupError.message}`);
      }
    }
    throw error;
  }
}

export async function updateProduct(id, changes, { imageFile } = {}) {
  if (changes && Object.hasOwn(changes, "quantity")) {
    throw new HttpError(400, QUANTITY_EDIT_MESSAGE);
  }
  if (changes?.price !== undefined && changes.price > MAX_PRODUCT_PRICE) {
    throw new HttpError(400, `Price must be at most ${MAX_PRODUCT_PRICE}.`);
  }
  if (changes?.brand !== undefined && changes.brand !== PRODUCT_BRAND) {
    throw new HttpError(400, BRAND_MESSAGE);
  }
  return rethrowDuplicate(async () => {
    const existing = await Product.findById(id);
    if (!existing) throw new HttpError(404, NOT_FOUND);
    if (existing.archivedAt) throw new HttpError(409, ARCHIVED_PRODUCT);

    const nextSku = changes.sku !== undefined ? changes.sku : existing.sku;
    const nextCategory = changes.category !== undefined ? changes.category : existing.category;
    if (!skuMatchesCategory(nextSku, nextCategory)) {
      throw new HttpError(400, SKU_CATEGORY_MESSAGE);
    }
    if (changes.sku !== undefined) await assertSkuAvailable(changes.sku, id);

    const $set = { ...changes };
    if (Object.hasOwn($set, "brand")) $set.brand = PRODUCT_BRAND;
    const previousImageUrl = existing.imageUrl;
    const nextImageUrl = imageFile ? await storeProductImage(imageFile) : null;
    if (nextImageUrl) $set.imageUrl = nextImageUrl;

    let product;
    try {
      product = await Product.findOneAndUpdate(
        { _id: id, archivedAt: null },
        { $set },
        { new: true, runValidators: true },
      );
      if (!product) {
        const latest = await Product.findById(id);
        if (!latest) throw new HttpError(404, NOT_FOUND);
        if (latest.archivedAt) throw new HttpError(409, ARCHIVED_PRODUCT);
        throw new HttpError(404, NOT_FOUND);
      }
    } catch (error) {
      if (nextImageUrl) {
        try {
          await removeProductImage(nextImageUrl);
        } catch (cleanupError) {
          console.error(`Could not remove failed product image ${nextImageUrl}: ${cleanupError.message}`);
        }
      }
      throw error;
    }
    if (nextImageUrl && previousImageUrl) {
      try {
        await removeProductImage(previousImageUrl);
      } catch (cleanupError) {
        console.error(`Could not remove replaced product image ${previousImageUrl}: ${cleanupError.message}`);
      }
    }
    return productProfile(product);
  });
}

async function setArchivedState(id, archived) {
  const current = await Product.findById(id);
  if (!current) throw new HttpError(404, NOT_FOUND);
  if (Boolean(current.archivedAt) === archived) return productProfile(current);
  const product = await Product.findOneAndUpdate(
    { _id: id, archivedAt: archived ? null : { $ne: null } },
    { $set: { archivedAt: archived ? new Date() : null } },
    { new: true, runValidators: true },
  );
  if (product) return productProfile(product);

  const latest = await Product.findById(id);
  if (!latest) throw new HttpError(404, NOT_FOUND);
  if (Boolean(latest.archivedAt) === archived) return productProfile(latest);
  throw new HttpError(409, archived ? "Product could not be archived." : "Product is not archived.");
}

export function archiveProduct(id) {
  return setArchivedState(id, true);
}

export function restoreProduct(id) {
  return setArchivedState(id, false);
}
