import { z } from "zod";
import { parseBody, parseObjectId } from "../http/validation.js";
import { paginationQueryShape } from "../http/pagination.js";
import { expiryDateSchema } from "../http/expiryDate.js";
import {
  ADJUSTMENT_DIRECTIONS,
  MAX_BATCH_CODE_LENGTH,
  MAX_MOVEMENT_NOTE,
  MAX_MOVEMENT_QUANTITY,
  MOVEMENT_TYPES,
} from "../models/constants.js";
import { isPositiveInteger } from "../models/validators.js";
import { listMovements, recordMovement } from "../services/movements.js";
import { batchCodeFormatMessage, isValidBatchCodeFormat } from "../validation/fieldRules.js";
import { recordAuditById } from "../services/audit.js";

const QUANTITY_MESSAGE = `Quantity must be a whole number from 1 to ${MAX_MOVEMENT_QUANTITY.toLocaleString("en-US")}.`;
const TYPE_MESSAGE = `Movement type must be one of: ${MOVEMENT_TYPES.join(", ")}.`;
const NOTE_MESSAGE = `Note must be ${MAX_MOVEMENT_NOTE} characters or fewer.`;
const BATCH_CODE_MESSAGE = batchCodeFormatMessage();
const listQuerySchema = z.strictObject({
  search: z.string({ error: "Search must be text." }).trim().max(100, "Search must be 100 characters or fewer.").optional(),
  ...paginationQueryShape,
});

const createSchema = z.strictObject({
  productId: z.string({ error: "Product is required." }),
  type: z.enum(MOVEMENT_TYPES, { error: TYPE_MESSAGE }),
  quantity: z.number({ error: QUANTITY_MESSAGE })
    .refine(
      (value) => isPositiveInteger(value) && Number.isSafeInteger(value) && value <= MAX_MOVEMENT_QUANTITY,
      QUANTITY_MESSAGE,
    ),
  note: z.string({ error: "Note must be text." }).trim().max(MAX_MOVEMENT_NOTE, NOTE_MESSAGE).optional(),
  direction: z.enum(ADJUSTMENT_DIRECTIONS, { error: "Direction must be in or out." }).optional(),
  batchCode: z.string({ error: BATCH_CODE_MESSAGE })
    .trim()
    .min(1, "Batch / lot code is required.")
    .max(MAX_BATCH_CODE_LENGTH, BATCH_CODE_MESSAGE)
    .refine(isValidBatchCodeFormat, BATCH_CODE_MESSAGE)
    .optional(),
  expiryDate: expiryDateSchema.optional(),
}).superRefine((value, context) => {
  if (value.type === "adjustment" && value.direction === undefined) {
    context.addIssue({ code: "custom", message: "Direction must be in or out for an adjustment." });
  }
  if (value.type !== "adjustment" && value.direction !== undefined) {
    context.addIssue({ code: "custom", message: "Direction is only allowed for an adjustment." });
  }
  const receivesBatch = ["restock", "stock_in", "return"].includes(value.type);
  if (receivesBatch && value.batchCode === undefined) {
    context.addIssue({ code: "custom", path: ["batchCode"], message: "Batch / lot code is required for stock-in." });
  }
  if (receivesBatch && value.expiryDate === undefined) {
    context.addIssue({ code: "custom", path: ["expiryDate"], message: "Expiry date is required for stock-in." });
  }
  // Sales, stock-outs, and adjustments name an existing batch; its expiry is already on record.
  if (!receivesBatch && value.expiryDate !== undefined) {
    context.addIssue({ code: "custom", path: ["expiryDate"], message: "Expiry date is only entered when stock arrives (restock, stock-in, or return)." });
  }
});

export const movementsController = {
  async listAll(req, res) {
    const query = parseBody(listQuerySchema, req.query);
    res.json(await listMovements(query));
  },

  async listMine(req, res) {
    const query = parseBody(listQuerySchema, req.query);
    res.json(await listMovements({ ...query, userId: req.user.id }));
  },

  async create(req, res) {
    const input = parseBody(createSchema, req.body);
    const productId = parseObjectId(input.productId, "Invalid product id.");
    const note = input.note ? input.note : undefined;
    const movement = await recordMovement(
      { ...input, productId, note },
      { actorId: req.user.id, actorRole: req.user.role },
    );
    await recordAuditById(req.user.id, {
      action: "stock_movement_recorded",
      entityType: "movement",
      entityId: movement.id,
      summary: `Recorded ${movement.type} of ${movement.quantity} units for ${movement.productName} (${movement.sku}).`,
      after: {
        type: movement.type,
        quantity: movement.quantity,
        quantityBefore: movement.quantityBefore,
        quantityAfter: movement.quantityAfter,
        sku: movement.sku,
      },
    });
    res.status(201).json({ movement });
  },
};
