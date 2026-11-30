import mongoose from "mongoose";
import {
  ADJUSTMENT_DIRECTIONS,
  MAX_MOVEMENT_NOTE,
  MAX_MOVEMENT_QUANTITY,
  MAX_PRODUCT_QUANTITY,
  MOVEMENT_TYPES,
} from "./constants.js";
import { isNonnegativeInteger, isPositiveInteger } from "./validators.js";

const batchAllocationSchema = new mongoose.Schema(
  {
    batchCode: { type: String, trim: true, maxlength: 80, default: null },
    expiryDate: { type: Date, default: null },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_MOVEMENT_QUANTITY,
      validate: {
        validator: (value) => isPositiveInteger(value) && value <= MAX_MOVEMENT_QUANTITY,
        message: `Batch allocation must be a whole number from 1 to ${MAX_MOVEMENT_QUANTITY}.`,
      },
    },
  },
  { _id: false },
);

const stockMovementSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, required: true, enum: MOVEMENT_TYPES },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_MOVEMENT_QUANTITY,
      validate: {
        validator: (value) => isPositiveInteger(value) && value <= MAX_MOVEMENT_QUANTITY,
        message: `Movement quantity must be a whole number from 1 to ${MAX_MOVEMENT_QUANTITY}.`,
      },
    },
    direction: {
      type: String,
      enum: ADJUSTMENT_DIRECTIONS,
      required() {
        return this.type === "adjustment";
      },
      validate: {
        validator(value) {
          if (this.type === "adjustment") {
            return value === "in" || value === "out";
          }
          return value === undefined || value === null;
        },
        message: "Direction is required for adjustments and must be omitted for other movement types.",
      },
    },
    note: { type: String, trim: true, maxlength: MAX_MOVEMENT_NOTE },
    quantityBefore: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_PRODUCT_QUANTITY,
      validate: {
        validator: (value) => isNonnegativeInteger(value) && value <= MAX_PRODUCT_QUANTITY,
        message: "quantityBefore must be a nonnegative integer within the stock ceiling.",
      },
    },
    quantityAfter: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_PRODUCT_QUANTITY,
      validate: {
        validator: (value) => isNonnegativeInteger(value) && value <= MAX_PRODUCT_QUANTITY,
        message: "quantityAfter must be a nonnegative integer within the stock ceiling.",
      },
    },
    productName: { type: String, required: true, trim: true, maxlength: 120 },
    // Snapshot of Product.sku, so it uses the same 7-character shape as the source field.
    sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 7 },
    batchAllocations: { type: [batchAllocationSchema], default: [] },
  },
  {
    collection: "stockMovements",
    timestamps: { createdAt: true, updatedAt: false },
    autoCreate: false,
    autoIndex: false,
  },
);

stockMovementSchema.index({ createdAt: -1 });
stockMovementSchema.index({ userId: 1, createdAt: -1 });
stockMovementSchema.index({ productId: 1, createdAt: -1 });

export const StockMovement = mongoose.model("StockMovement", stockMovementSchema);
