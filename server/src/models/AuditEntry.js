import mongoose from "mongoose";

const auditEntrySchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    actorName: { type: String, required: true, trim: true, maxlength: 100 },
    actorRole: { type: String, required: true, enum: ["admin", "user"] },
    action: { type: String, required: true, trim: true, maxlength: 80 },
    entityType: { type: String, required: true, enum: ["product", "account", "movement"] },
    entityId: { type: mongoose.Schema.Types.Mixed, required: true },
    summary: { type: String, required: true, trim: true, maxlength: 500 },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  {
    collection: "auditEntries",
    timestamps: { createdAt: true, updatedAt: false },
    autoCreate: false,
    autoIndex: false,
  },
);

auditEntrySchema.index({ createdAt: -1 });
auditEntrySchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditEntrySchema.index({ actorId: 1, createdAt: -1 });

export const AuditEntry = mongoose.model("AuditEntry", auditEntrySchema);
