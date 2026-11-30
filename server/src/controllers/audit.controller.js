import { z } from "zod";
import { AuditEntry } from "../models/AuditEntry.js";
import { paginationQueryShape } from "../http/pagination.js";
import { paginationFor } from "../http/pagination.js";
import { parseBody } from "../http/validation.js";

const querySchema = z.strictObject({
  entityType: z.enum(["product", "account", "movement"]).optional(),
  search: z.string().trim().max(100).optional(),
  ...paginationQueryShape,
});

function profile(entry) {
  return {
    id: String(entry._id),
    actorId: String(entry.actorId),
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    summary: entry.summary,
    before: entry.before ?? null,
    after: entry.after ?? null,
    createdAt: entry.createdAt instanceof Date ? entry.createdAt.toISOString() : null,
  };
}

export function createAuditController() {
  return {
    async list(req, res) {
      const query = parseBody(querySchema, req.query);
      const filter = {};
      if (query.entityType) filter.entityType = query.entityType;
      if (query.search) {
        const pattern = new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        filter.$or = [{ summary: pattern }, { actorName: pattern }, { action: pattern }];
      }
      const totalItems = await AuditEntry.countDocuments(filter);
      const pagination = paginationFor(query.page, query.pageSize, totalItems);
      const entries = await AuditEntry.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((pagination.page - 1) * pagination.pageSize)
        .limit(pagination.pageSize);
      res.json({ entries: entries.map(profile), pagination });
    },
  };
}
