import React from "react";
import { ClipboardList, Sparkles, X } from "lucide-react";
import {
  MAX_EXPIRY_DATE,
  MAX_MOVEMENT_NOTE,
  MAX_MOVEMENT_QUANTITY,
  MIN_EXPIRY_DATE,
} from "../../lib/constants";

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
                  onChange={(e) => setMovementForm({ ...movementForm, type: e.target.value })}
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
                    onChange={(e) => setMovementForm({ ...movementForm, direction: e.target.value })}
                  >
                    <option value="in">Add units</option>
                    <option value="out">Remove units</option>
                  </select>
                  <FieldError message={fieldErrors.direction} />
                </label>
              )}
              {tracksBatch && (
                <div className="form-grid">
                  <label>
                    Batch / lot code
                    <input
                      value={movementForm.batchCode}
                      maxLength={80}
                      required
                      aria-invalid={Boolean(fieldErrors.batchCode)}
                      onChange={(e) => setMovementForm({ ...movementForm, batchCode: e.target.value })}
                      placeholder="e.g. LOT-2026-04"
                    />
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
                      aria-invalid={Boolean(fieldErrors.expiryDate)}
                      onChange={(e) => setMovementForm({ ...movementForm, expiryDate: e.target.value })}
                    />
                    <FieldError message={fieldErrors.expiryDate} />
                  </label>
                  <span className="field-hint form-grid-hint">Stock from the same batch and expiry is combined. Expiry years must be from 2025 to 2050.</span>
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
