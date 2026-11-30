import { AuditEntry } from "../models/AuditEntry.js";
import { User } from "../models/User.js";

export async function recordAudit({ actor, action, entityType, entityId, summary, before = null, after = null, session = null }) {
  if (!actor) throw new Error("An audit actor is required.");
  const entry = {
    actorId: actor._id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    entityType,
    entityId: String(entityId),
    summary,
    before,
    after,
  };
  const options = session ? { session } : {};
  await AuditEntry.create([entry], { ...options, ordered: true });
  return entry;
}

export async function recordAuditById(actorId, entry) {
  const actor = await User.findById(actorId);
  if (!actor) return null;
  return recordAudit({ actor, ...entry });
}
