import React from "react";
import { ClipboardList, Sparkles, X } from "lucide-react";
import {
  MAX_EXPIRY_DATE,
  MAX_MOVEMENT_NOTE,
  MAX_MOVEMENT_QUANTITY,
  MIN_EXPIRY_DATE,
} from "../../lib/constants";
import { batchChoices, defaultBatchCode, movementPicksBatch } from "../../lib/products";
import { batchCodeExample } from "../../lib/validation";

function formatExpiry(date) {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

function FieldError({ message }) {
  return message ? <span className="field-error">{message}</span> : null;
}

export function MovementModal({
  movementModal,
  setMovementModal,
  movementForm,
  setMovementForm,
  movementTypes,
  isAdmin,
  saveMovement,
  movementPending,
  fieldErrors = {},
}) {
  React.useEffect(() => {
    if (!movementModal) return undefined;
    const onKeyDown = (event) => {
      // An in-flight movement must not be interrupted by an accidental Escape.
      if (event.key === "Escape" && !movementPending) setMovementModal(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [movementModal, movementPending, setMovementModal]);

  const tracksBatch = ["restock", "stock_in", "return"].includes(movementForm.type);
  const picksBatch = movementPicksBatch(movementForm.type);
  const { batches, untrackedUnits } = batchChoices(movementModal);
  const removing = movementForm.type !== "adjustment" || movementForm.direction === "out";
  const offerUntracked = removing && untrackedUnits > 0;
  const matchingBatch = tracksBatch ? batches.find((batch) => batch.batchCode === movementForm.batchCode.trim()) : null;

  function changeType(type) {
    const keepsPick = movementPicksBatch(type) && batches.some((batch) => batch.batchCode === movementForm.batchCode);
    setMovementForm({
      ...movementForm,
      type,
      batchCode: keepsPick ? movementForm.batchCode : defaultBatchCode(type, movementModal),
      expiryDate: "",
    });
  }

  function changeBatchCode(batchCode) {
    const existing = batches.find((batch) => batch.batchCode === batchCode.trim());
    setMovementForm({ ...movementForm, batchCode, expiryDate: existing ? existing.expiryDate : movementForm.expiryDate });
  }

  return movementModal && (
        <div className="modal-shade" onMouseDown={(e) => {
          if (e.target === e.currentTarget) setMovementModal(null);
        }}>
          <div className="product-modal" role="dialog" aria-modal="true" aria-label={`Update stock for ${movementModal.name}`}>
            <div className="modal-head">
              <div>
                <div className="eyebrow"><ClipboardList size={12} /> {movementModal.sku}</div>
                <h2>Update stock</h2>
                <p className="muted">{movementModal.name} · {movementModal.quantity} on hand</p>
              </div>
              <button type="button" className="close-btn" onClick={() => setMovementModal(null)}><X size={18} /></button>
            </div>
            <form onSubmit={saveMovement} className="product-form" noValidate>
              <label>
                Movement
                <select
                  value={movementForm.type}
                  aria-invalid={Boolean(fieldErrors.type)}
                  onChange={(e) => changeType(e.target.value)}
                >
                  {movementTypes.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
                </select>
                <FieldError message={fieldErrors.type} />
              </label>
              {movementForm.type === "adjustment" && (
                <label>
                  Direction
                  <select
                    value={movementForm.direction}
                    aria-invalid={Boolean(fieldErrors.direction)}
                    onChange={(e) => setMovementForm({
                      ...movementForm,
                      direction: e.target.value,
                      batchCode: movementForm.batchCode || defaultBatchCode("adjustment", movementModal),
                    })}
                  >
                    <option value="in">Add units</option>
                    <option value="out">Remove units</option>
                  </select>
                  <FieldError message={fieldErrors.direction} />
                </label>
              )}
              {picksBatch && (batches.length > 0 || offerUntracked) && (
                <label>
                  Batch / lot
                  <select
                    value={movementForm.batchCode}
                    aria-invalid={Boolean(fieldErrors.batchCode)}
                    onChange={(e) => setMovementForm({ ...movementForm, batchCode: e.target.value })}
                  >
                    {!movementForm.batchCode && !offerUntracked && <option value="" disabled>Choose a batch</option>}
                    {batches.map((batch) => (
                      <option key={batch.batchCode} value={batch.batchCode}>
                        {batch.batchCode} · exp {formatExpiry(batch.expiryDate)} · {batch.quantity} on hand
                      </option>
                    ))}
                    {offerUntracked && <option value="">No batch (untracked) · {untrackedUnits} on hand</option>}
                  </select>
                  <span className="field-hint">
                    {removing ? "Units are removed from this batch. Earliest expiry is selected first." : "Units are added to this existing batch and keep its expiry date."}
                  </span>
                  <FieldError message={fieldErrors.batchCode} />
                </label>
              )}
              {tracksBatch && (
                <div className="form-grid">
                  <label>
                    Batch / lot code
                    <input
                      value={movementForm.batchCode}
                      maxLength={15}
                      required
                      list="movement-existing-batches"
                      aria-invalid={Boolean(fieldErrors.batchCode)}
                      onChange={(e) => changeBatchCode(e.target.value)}
                      placeholder={`e.g. ${batchCodeExample(movementModal.sku)}`}
                    />
                    <datalist id="movement-existing-batches">
                      {batches.map((batch) => <option key={batch.batchCode} value={batch.batchCode}>{`exp ${batch.expiryDate}`}</option>)}
                    </datalist>
                    <span className="field-hint">Format: {batchCodeExample(movementModal.sku)}</span>
                    <FieldError message={fieldErrors.batchCode} />
                  </label>
                  <label>
                    Expiry date
                    <input
                      type="date"
                      value={movementForm.expiryDate}
                      min={MIN_EXPIRY_DATE}
                      max={MAX_EXPIRY_DATE}
                      required
                      readOnly={Boolean(matchingBatch)}
                      title={matchingBatch ? "This batch already has an expiry date on record." : undefined}
                      aria-invalid={Boolean(fieldErrors.expiryDate)}
                      onChange={(e) => setMovementForm({ ...movementForm, expiryDate: e.target.value })}
                    />
                    <FieldError message={fieldErrors.expiryDate} />
                  </label>
                  <span className="field-hint form-grid-hint">
                    {matchingBatch
                      ? `Adding to existing batch ${matchingBatch.batchCode} (${matchingBatch.quantity} on hand).`
                      : "Enter a new batch code for a new delivery, or pick an existing one to add to it. Expiry years must be from 2025 to 2050."}
                  </span>
                </div>
              )}
              <label>
                Units
                <input
                  type="number"
                  min="1"
                  max={MAX_MOVEMENT_QUANTITY}
                  step="1"
                  inputMode="numeric"
                  value={movementForm.quantity}
                  aria-invalid={Boolean(fieldErrors.quantity)}
                  onChange={(e) => setMovementForm({ ...movementForm, quantity: e.target.value })}
                  placeholder="1"
                />
                <FieldError message={fieldErrors.quantity} />
              </label>
              <label>
                Note
                <input
                  value={movementForm.note}
                  maxLength={MAX_MOVEMENT_NOTE}
                  aria-invalid={Boolean(fieldErrors.note)}
                  onChange={(e) => setMovementForm({ ...movementForm, note: e.target.value })}
                  placeholder={isAdmin ? "New shipment, count fix..." : "Received stock, items leaving the shelf..."}
                />
                <FieldError message={fieldErrors.note} />
              </label>
              <div className="form-actions">
                <button type="button" className="secondary-btn" onClick={() => setMovementModal(null)} disabled={movementPending}>Cancel</button>
                <button type="submit" className="primary-btn" disabled={movementPending}><Sparkles size={15} /> Save movement</button>
              </div>
            </form>
          </div>
        </div>
  );
}
