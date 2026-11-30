import { AdminGuard } from "../models/AdminGuard.js";
import { Product } from "../models/Product.js";
import { StockMovement } from "../models/StockMovement.js";
import { User } from "../models/User.js";
import { AuditEntry } from "../models/AuditEntry.js";

/**
 * Creates the schema indexes (including unique SKU/username/email).
 * Safe to call on every boot and from seed; MongoDB is idempotent for matching definitions.
 */
export async function ensureIndexes() {
  await Promise.all([
    User.createIndexes(),
    Product.createIndexes(),
    StockMovement.createIndexes(),
    AdminGuard.createIndexes(),
    AuditEntry.createIndexes(),
  ]);
}
