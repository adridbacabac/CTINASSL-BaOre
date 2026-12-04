import { z } from "zod";
import { HttpError } from "../http/errors.js";
import { parseBody, parseObjectId } from "../http/validation.js";
import { paginationQueryShape } from "../http/pagination.js";
import { expiryDateSchema } from "../http/expiryDate.js";
import { recordAuditById } from "../services/audit.js";
import {
  CATEGORIES,
  DEFAULT_REORDER_POINT,
  EXPIRY_FILTERS,
  MAX_BATCH_CODE_LENGTH,
  MAX_PRODUCT_PRICE,
  MAX_PRODUCT_QUANTITY,
  PRODUCT_BRAND,
  PRODUCT_NAME_MAX,
  SHADE_MAX,
} from "../models/constants.js";
import { hasAtMostTwoDecimalPlaces, isNonnegativeInteger } from "../models/validators.js";
import { archiveProduct, createProduct, getProduct, getProductSummary, listProducts, restoreProduct, updateProduct } from "../services/products.js";
import {
  batchCodeFormatMessage,
  batchCodeMatchesSku,
  BRAND_MESSAGE,
  hasMinLetters,
  isLockedBrand,
  isValidSkuFormat,
  PRICE_MESSAGE,
  PRODUCT_NAME_MESSAGE,
  SHADE_MESSAGE,
  SKU_CATEGORY_MESSAGE,
  SKU_FORMAT_MESSAGE,
  skuMatchesCategory,
} from "../validation/fieldRules.js";

const CATEGORY_MESSAGE = `Category must be one of: ${CATEGORIES.join(", ")}.`;
const QUANTITY_MESSAGE = `Quantity must be a whole number from 0 to ${MAX_PRODUCT_QUANTITY.toLocaleString("en-US")}.`;
const REORDER_POINT_MESSAGE = `Reorder point must be a whole number from 0 to ${MAX_PRODUCT_QUANTITY.toLocaleString("en-US")}.`;
const QUANTITY_EDIT_MESSAGE = "Quantity cannot be edited here. Record a stock movement to change it.";
const BATCH_CODE_MESSAGE = batchCodeFormatMessage();

const nameSchema = z.string({ error: "Product name is required." })
  .trim()
  .min(1, "Product name is required.")
  .max(PRODUCT_NAME_MAX, PRODUCT_NAME_MESSAGE)
  .refine((value) => hasMinLetters(value, 3), PRODUCT_NAME_MESSAGE);

const categorySchema = z.enum(CATEGORIES, { error: CATEGORY_MESSAGE });

const skuSchema = z.string({ error: "SKU is required." })
  .trim()
  .min(1, "SKU is required.")
  .refine((value) => isValidSkuFormat(value), SKU_FORMAT_MESSAGE);

const brandSchema = z.string({ error: BRAND_MESSAGE })
  .trim()
  .refine(isLockedBrand, BRAND_MESSAGE);

const shadeSchema = z.string({ error: "Shade / color is required." })
  .trim()
  .min(1, "Shade / color is required.")
  .max(SHADE_MAX, SHADE_MESSAGE)
  .refine((value) => hasMinLetters(value, 3), SHADE_MESSAGE);

const quantitySchema = z.number({ error: QUANTITY_MESSAGE })
  .refine(
    (value) => isNonnegativeInteger(value) && Number.isSafeInteger(value) && value <= MAX_PRODUCT_QUANTITY,
    QUANTITY_MESSAGE,
  );

const reorderPointSchema = z.number({ error: REORDER_POINT_MESSAGE })
  .refine(
    (value) => isNonnegativeInteger(value) && Number.isSafeInteger(value) && value <= MAX_PRODUCT_QUANTITY,
    REORDER_POINT_MESSAGE,
  );

const priceSchema = z.number({ error: PRICE_MESSAGE })
  .refine(
    (value) => hasAtMostTwoDecimalPlaces(value) && value >= 0 && value <= MAX_PRODUCT_PRICE,
    PRICE_MESSAGE,
  );

const createSchema = z.strictObject({
  name: nameSchema,
  category: categorySchema,
  sku: skuSchema,
  brand: brandSchema.optional(),
  shade: shadeSchema,
  quantity: quantitySchema.optional().default(0),
  batchCode: z.string({ error: "Batch / lot code is required for opening stock." })
    .trim()
    .min(1, "Batch / lot code is required for opening stock.")
    .max(MAX_BATCH_CODE_LENGTH, BATCH_CODE_MESSAGE)
    .optional(),
  expiryDate: expiryDateSchema.optional(),
  reorderPoint: reorderPointSchema.optional().default(DEFAULT_REORDER_POINT),
  price: priceSchema,
}).superRefine((value, ctx) => {
  if (!skuMatchesCategory(value.sku, value.category)) {
    ctx.addIssue({ code: "custom", path: ["sku"], message: SKU_CATEGORY_MESSAGE });
  }
  if (value.batchCode !== undefined && !batchCodeMatchesSku(value.batchCode, value.sku)) {
    ctx.addIssue({ code: "custom", path: ["batchCode"], message: batchCodeFormatMessage(value.sku) });
  }
  if (value.brand !== undefined && !isLockedBrand(value.brand)) {
    ctx.addIssue({ code: "custom", path: ["brand"], message: BRAND_MESSAGE });
  }
  if (value.quantity > 0) {
    if (value.batchCode === undefined) {
      ctx.addIssue({ code: "custom", path: ["batchCode"], message: "Batch / lot code is required for opening stock." });
    }
    if (value.expiryDate === undefined) {
      ctx.addIssue({ code: "custom", path: ["expiryDate"], message: "Expiry date is required for opening stock." });
    }
  } else if (value.batchCode !== undefined || value.expiryDate !== undefined) {
    ctx.addIssue({ code: "custom", message: "Batch and expiry are only allowed when opening quantity is greater than 0." });
  }
});

const updateSchema = z.strictObject({
  name: nameSchema.optional(),
  category: categorySchema.optional(),
  sku: skuSchema.optional(),
  brand: brandSchema.optional(),
  shade: shadeSchema.optional(),
  reorderPoint: reorderPointSchema.optional(),
  price: priceSchema.optional(),
});

const listQuerySchema = z.strictObject({
  search: z.string({ error: "Search must be text." }).trim().max(100, "Search must be 100 characters or fewer.").optional(),
  family: z.string({ error: "Family must be text." }).trim().min(1).max(PRODUCT_NAME_MAX).optional(),
  category: categorySchema.optional(),
  stockStatus: z.enum(["in_stock", "low_stock", "out_of_stock"]).optional(),
  expiry: z.enum(EXPIRY_FILTERS, { error: "Expiry filter must be expired, expiring_soon, or attention." }).optional(),
  archived: z.enum(["true", "false"], { error: "Archived must be true or false." }).optional(),
  ...paginationQueryShape,
});

function productId(req) {
  return parseObjectId(req.params.id, "Invalid product id.");
}

function rejectQuantityEdit(body) {
  if (body && typeof body === "object" && !Array.isArray(body) && Object.hasOwn(body, "quantity")) {
    throw new HttpError(400, QUANTITY_EDIT_MESSAGE);
  }
}

function productRequestBody(req) {
  if (!req.is("multipart/form-data")) return req.body;
  if (typeof req.body?.product !== "string") {
    throw new HttpError(400, "Invalid product details.");
  }
  try {
    return JSON.parse(req.body.product);
  } catch {
    throw new HttpError(400, "Invalid product details.");
  }
}

export const productsController = {
  async list(req, res) {
    const query = parseBody(listQuerySchema, req.query);
    if (query.archived === "true" && req.user.role !== "admin") {
      throw new HttpError(403, "You do not have access to this action.");
    }
    res.json(await listProducts(query));
  },

  async summary(req, res) {
    res.json({ summary: await getProductSummary() });
  },

  async get(req, res) {
    res.json({ product: await getProduct(productId(req)) });
  },

  async create(req, res) {
    const input = parseBody(createSchema, productRequestBody(req));
    const product = await createProduct(
      { ...input, brand: PRODUCT_BRAND },
      { actorId: req.user.id, imageFile: req.file },
    );
    await recordAuditById(req.user.id, {
      action: "product_created",
      entityType: "product",
      entityId: product.id,
      summary: `Created ${product.name} (${product.sku}).`,
      after: { name: product.name, sku: product.sku, quantity: product.quantity, price: product.price },
    });
    res.status(201).json({ product });
  },

  async update(req, res) {
    const id = productId(req);
    const body = productRequestBody(req);
    rejectQuantityEdit(body);
    const changes = parseBody(updateSchema, body);
    if (Object.keys(changes).length === 0 && !req.file) {
      throw new HttpError(400, "Send at least one field to update.");
    }
    if (Object.hasOwn(changes, "brand")) {
      if (!isLockedBrand(changes.brand)) throw new HttpError(400, BRAND_MESSAGE);
      changes.brand = PRODUCT_BRAND;
    }
    const product = await updateProduct(id, changes, { imageFile: req.file });
    await recordAuditById(req.user.id, {
      action: "product_updated",
      entityType: "product",
      entityId: id,
      summary: `Updated ${product.name} (${product.sku}).`,
      after: changes,
    });
    res.json({ product });
  },

  async remove(req, res) {
    const product = await archiveProduct(productId(req));
    await recordAuditById(req.user.id, {
      action: "product_archived",
      entityType: "product",
      entityId: product.id,
      summary: `Archived ${product.name} (${product.sku}).`,
      before: { isArchived: false },
      after: { isArchived: true },
    });
    res.json({ message: "Product archived.", product });
  },

  async archive(req, res) {
    const product = await archiveProduct(productId(req));
    await recordAuditById(req.user.id, {
      action: "product_archived",
      entityType: "product",
      entityId: product.id,
      summary: `Archived ${product.name} (${product.sku}).`,
      before: { isArchived: false },
      after: { isArchived: true },
    });
    res.json({ product });
  },

  async restore(req, res) {
    const product = await restoreProduct(productId(req));
    await recordAuditById(req.user.id, {
      action: "product_restored",
      entityType: "product",
      entityId: product.id,
      summary: `Restored ${product.name} (${product.sku}).`,
      before: { isArchived: true },
      after: { isArchived: false },
    });
    res.json({ product });
  },
};
