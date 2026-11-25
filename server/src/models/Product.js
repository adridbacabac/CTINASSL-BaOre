import mongoose from "mongoose";
import {
  CATEGORIES,
  LOW_STOCK_THRESHOLD,
  MAX_PRODUCT_PRICE,
  MAX_PRODUCT_QUANTITY,
  PRODUCT_BRAND,
  PRODUCT_NAME_MAX,
  SHADE_MAX,
  SKU_PATTERN,
} from "./constants.js";
import { hasAtMostTwoDecimalPlaces, isNonnegativeInteger } from "./validators.js";
import { hasMinLetters, isLockedBrand, skuMatchesCategory } from "../validation/fieldRules.js";

export function deriveStockStatus(quantity) {
  if (quantity <= 0) return "out_of_stock";
  if (quantity <= LOW_STOCK_THRESHOLD) return "low_stock";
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
  return deriveStockStatus(this.quantity);
});

productSchema.index({ sku: 1 }, { unique: true });

export const Product = mongoose.model("Product", productSchema);
