import { HttpError } from "../http/errors.js";
import { MAX_MOVEMENT_NOTE, MAX_MOVEMENT_QUANTITY, MAX_PRODUCT_QUANTITY } from "../models/constants.js";
import { Product } from "../models/Product.js";
import { StockMovement } from "../models/StockMovement.js";
import { paginationFor } from "../http/pagination.js";
import { runTransaction } from "./transaction.js";
import { batchCodeFormatMessage, batchCodeMatchesSku } from "../validation/fieldRules.js";

const NOT_FOUND = "Product not found.";
const FORBIDDEN = "You do not have access to this action.";
const INSUFFICIENT = "There is not enough stock for that movement.";
const QUANTITY_TOO_LARGE = `Quantity must be at most ${MAX_MOVEMENT_QUANTITY.toLocaleString("en-US")}.`;
const STOCK_CEILING = `That movement would push stock above ${MAX_PRODUCT_QUANTITY.toLocaleString("en-US")}.`;
const NOTE_TOO_LONG = `Note must be ${MAX_MOVEMENT_NOTE} characters or fewer.`;
const BATCH_CODE_CONFLICT = "That batch / lot code already exists with a different expiry date.";
const UNKNOWN_BATCH = "That batch / lot code does not exist for this product.";
const CHOOSE_BATCH_OUT = "Choose the batch / lot to remove stock from.";
const CHOOSE_BATCH_IN = "Choose the batch / lot to add the units to.";

const ADMIN_MOVEMENT_TYPES = ["restock", "sale", "adjustment", "return"];
const USER_MOVEMENT_TYPES = ["stock_in", "stock_out"];
const BATCHED_IN_TYPES = ["restock", "stock_in", "return"];

function isoDate(value) {
  return value instanceof Date ? value.toISOString() : null;
}

// Same effect as src/lib/stock.js movementDelta. The server does not import the frontend module.
export function movementDelta(movement) {
  if (movement.type === "sale" || movement.type === "stock_out") return -movement.quantity;
  if (movement.type === "restock" || movement.type === "return" || movement.type === "stock_in") return movement.quantity;
  return movement.direction === "out" ? -movement.quantity : movement.quantity;
}

export function movementProfile(movement) {
  const profile = {
    id: String(movement._id),
    productId: String(movement.productId),
    productName: movement.productName,
    sku: movement.sku,
    userId: String(movement.userId),
    type: movement.type,
    quantity: movement.quantity,
    quantityBefore: movement.quantityBefore,
    quantityAfter: movement.quantityAfter,
    createdAt: isoDate(movement.createdAt),
    batchAllocations: (movement.batchAllocations ?? []).map((allocation) => ({
      batchCode: allocation.batchCode ?? null,
      expiryDate: isoDate(allocation.expiryDate)?.slice(0, 10) ?? null,
      quantity: allocation.quantity,
    })),
  };
  if (movement.direction) profile.direction = movement.direction;
  if (movement.note) profile.note = movement.note;
  return profile;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listMovements({ userId, search, page = 1, pageSize = 25 } = {}) {
  const filter = userId ? { userId } : {};
  if (search) {
    const pattern = new RegExp(escapeRegex(search), "i");
    const typePattern = new RegExp(escapeRegex(search.replace(/\s+/g, "_")), "i");
    filter.$or = [
      { productName: pattern },
      { sku: pattern },
      { note: pattern },
      { type: pattern },
      { type: typePattern },
    ];
  }
  const totalItems = await StockMovement.countDocuments(filter);
  const pagination = paginationFor(page, pageSize, totalItems);
  const movements = await StockMovement.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((pagination.page - 1) * pageSize)
    .limit(pageSize);
  return { movements: movements.map(movementProfile), pagination };
}

export async function recordMovement(input, { actorId, actorRole }) {
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > MAX_MOVEMENT_QUANTITY) {
    throw new HttpError(400, QUANTITY_TOO_LARGE);
  }
  if (input.note && input.note.length > MAX_MOVEMENT_NOTE) {
    throw new HttpError(400, NOTE_TOO_LONG);
  }
  return runTransaction(async (session) => {
    const product = await Product.findById(input.productId).session(session);
    if (!product) throw new HttpError(404, NOT_FOUND);

    const allowed = actorRole === "admin" ? ADMIN_MOVEMENT_TYPES : USER_MOVEMENT_TYPES;
    if (!allowed.includes(input.type)) throw new HttpError(403, FORBIDDEN);
    if (product.archivedAt) {
      throw new HttpError(409, "Archived products must be restored before stock can be changed.");
    }
    if (input.batchCode !== undefined && !batchCodeMatchesSku(input.batchCode, product.sku)) {
      throw new HttpError(400, batchCodeFormatMessage(product.sku));
    }

    const delta = movementDelta(input);
    const projected = product.quantity + delta;
    if (projected > MAX_PRODUCT_QUANTITY) throw new HttpError(400, STOCK_CEILING);

    const batches = (product.batches ?? []).map((batch) => ({
      batchCode: batch.batchCode,
      expiryDate: batch.expiryDate,
      quantity: batch.quantity,
    }));
    const batchAllocations = [];
    if (BATCHED_IN_TYPES.includes(input.type)) {
      const expiryDate = new Date(`${input.expiryDate}T00:00:00.000Z`);
      const existing = batches.find((batch) => batch.batchCode === input.batchCode);
      if (existing && existing.expiryDate.toISOString().slice(0, 10) !== input.expiryDate) {
        throw new HttpError(409, BATCH_CODE_CONFLICT);
      }
      if (existing) existing.quantity += input.quantity;
      else batches.push({ batchCode: input.batchCode, expiryDate, quantity: input.quantity });
      batchAllocations.push({ batchCode: input.batchCode, expiryDate, quantity: input.quantity });
    } else {
      const stocked = batches.filter((batch) => batch.quantity > 0);
      const untrackedQuantity = Math.max(0, product.quantity - stocked.reduce((sum, batch) => sum + batch.quantity, 0));
      const chosen = input.batchCode === undefined
        ? null
        : stocked.find((batch) => batch.batchCode === input.batchCode);
      if (input.batchCode !== undefined && !chosen) throw new HttpError(400, UNKNOWN_BATCH);

      if (delta < 0) {
        if (chosen) {
          if (chosen.quantity < input.quantity) {
            throw new HttpError(409, `Batch ${chosen.batchCode} only has ${chosen.quantity} unit(s).`);
          }
          chosen.quantity -= input.quantity;
          batchAllocations.push({ batchCode: chosen.batchCode, expiryDate: chosen.expiryDate, quantity: input.quantity });
        } else if (untrackedQuantity >= input.quantity) {
          // Legacy units recorded before batches existed can still be removed without a batch.
          batchAllocations.push({ batchCode: null, expiryDate: null, quantity: input.quantity });
        } else if (stocked.length > 0) {
          throw new HttpError(400, CHOOSE_BATCH_OUT);
        } else {
          throw new HttpError(409, INSUFFICIENT);
        }
      } else if (chosen) {
        chosen.quantity += input.quantity;
        batchAllocations.push({ batchCode: chosen.batchCode, expiryDate: chosen.expiryDate, quantity: input.quantity });
      } else if (stocked.length > 0) {
        throw new HttpError(400, CHOOSE_BATCH_IN);
      }
    }

    const filter = delta < 0
      ? { _id: product._id, archivedAt: null, quantity: { $gte: input.quantity } }
      : { _id: product._id, archivedAt: null };
    const update = { $inc: { quantity: delta }, $set: { batches: batches.filter((batch) => batch.quantity > 0) } };
    const before = await Product.findOneAndUpdate(
      filter,
      update,
      { session, returnDocument: "before", timestamps: true, runValidators: true },
    );
    if (!before) {
      const latest = await Product.findById(product._id);
      if (latest?.archivedAt) throw new HttpError(409, "Archived products must be restored before stock can be changed.");
      throw new HttpError(delta < 0 ? 409 : 404, delta < 0 ? INSUFFICIENT : NOT_FOUND);
    }

    const [movement] = await StockMovement.create([{
      productId: before._id,
      userId: actorId,
      type: input.type,
      quantity: input.quantity,
      ...(input.type === "adjustment" ? { direction: input.direction } : {}),
      ...(input.note ? { note: input.note } : {}),
      quantityBefore: before.quantity,
      quantityAfter: before.quantity + delta,
      productName: before.name,
      sku: before.sku,
      batchAllocations,
    }], { session, ordered: true });
    return movementProfile(movement);
  });
}
