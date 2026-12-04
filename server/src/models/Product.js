import mongoose from "mongoose";
import {
  BATCH_CODE_PATTERN,
  CATEGORIES,
  DEFAULT_REORDER_POINT,
  MAX_PRODUCT_PRICE,
  MAX_PRODUCT_QUANTITY,
  PRODUCT_BRAND,
  PRODUCT_NAME_MAX,
  SHADE_MAX,
  SKU_PATTERN,
} from "./constants.js";
import { hasAtMostTwoDecimalPlaces, isNonnegativeInteger } from "./validators.js";
import { hasMinLetters, isLockedBrand, skuMatchesCategory } from "../validation/fieldRules.js";

const batchSchema = new mongoose.Schema(
  {
    batchCode: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      validate: {
        validator: (value) => BATCH_CODE_PATTERN.test(value),
        message: "Batch / lot code must look like LIP-001-OPEN-01 (the product SKU, OPEN, then a two-digit number).",
      },
    },
    expiryDate: { type: Date, required: true },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_PRODUCT_QUANTITY,
      validate: {
        validator: (value) => isNonnegativeInteger(value) && value > 0 && value <= MAX_PRODUCT_QUANTITY,
        message: `Batch quantity must be a whole number from 1 to ${MAX_PRODUCT_QUANTITY}.`,
      },
    },
  },
  { _id: false },
);

export function deriveStockStatus(quantity, reorderPoint = DEFAULT_REORDER_POINT) {
  if (quantity <= 0) return "out_of_stock";
  if (quantity <= reorderPoint) return "low_stock";
  return "in_stock";
}

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: PRODUCT_NAME_MAX,
      validate: {
        validator: (value) => hasMinLetters(value, 3),
        message: `Product name must include at least 3 letters and be ${PRODUCT_NAME_MAX} characters or fewer.`,
      },
    },
    category: { type: String, required: true, enum: CATEGORIES },
    sku: {
      type: String,
      required: true,
      trim: true,
      maxlength: 7,
      validate: [
        {
          validator: (value) => SKU_PATTERN.test(value),
          message: "SKU must look like FAC-001 (three-letter category prefix, hyphen, three digits).",
        },
      ],
    },
    brand: {
      type: String,
      trim: true,
      default: PRODUCT_BRAND,
      maxlength: 80,
      validate: {
        validator: isLockedBrand,
        message: `Brand must be ${PRODUCT_BRAND}.`,
      },
    },
    shade: {
      type: String,
      required: true,
      trim: true,
      maxlength: SHADE_MAX,
      validate: {
        validator: (value) => hasMinLetters(value, 3),
        message: `Shade / color must include at least 3 letters and be ${SHADE_MAX} characters or fewer.`,
      },
    },
    imageUrl: {
      type: String,
      default: null,
      maxlength: 100,
      validate: {
        validator: (value) => value === null || /^\/uploads\/products\/[a-f0-9-]+\.(?:jpg|png|webp)$/.test(value),
        message: "Product image path is invalid.",
      },
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_PRODUCT_QUANTITY,
      validate: {
        validator: (value) => isNonnegativeInteger(value) && value <= MAX_PRODUCT_QUANTITY,
        message: `Quantity must be a whole number from 0 to ${MAX_PRODUCT_QUANTITY}.`,
      },
    },
    reorderPoint: {
      type: Number,
      default: DEFAULT_REORDER_POINT,
      min: 0,
      max: MAX_PRODUCT_QUANTITY,
      validate: {
        validator: (value) => isNonnegativeInteger(value) && value <= MAX_PRODUCT_QUANTITY,
        message: `Reorder point must be a whole number from 0 to ${MAX_PRODUCT_QUANTITY}.`,
      },
    },
    batches: { type: [batchSchema], default: [] },
    archivedAt: { type: Date, default: null },
    price: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_PRODUCT_PRICE,
      validate: {
        validator: (value) => hasAtMostTwoDecimalPlaces(value) && value <= MAX_PRODUCT_PRICE,
        message: `Price must be from 0 to ${MAX_PRODUCT_PRICE} with at most two decimal places.`,
      },
    },
  },
  {
    collection: "products",
    timestamps: true,
    autoCreate: false,
    autoIndex: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

productSchema.pre("validate", function matchSkuToCategory(next) {
  if (this.sku && this.category && !skuMatchesCategory(this.sku, this.category)) {
    this.invalidate("sku", "SKU prefix must match the selected category (FAC, LIP, CHK, EYE, TAB, or SKN).");
  }
  next();
});

productSchema.virtual("stockStatus").get(function stockStatus() {
  const reorderPoint = Number.isInteger(this.reorderPoint) ? this.reorderPoint : DEFAULT_REORDER_POINT;
  return deriveStockStatus(this.quantity, reorderPoint);
});

productSchema.index({ sku: 1 }, { unique: true });

export const Product = mongoose.model("Product", productSchema);
