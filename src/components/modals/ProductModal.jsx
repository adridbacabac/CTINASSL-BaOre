import React from "react";
import { Sparkles, X } from "lucide-react";
import {
  DEFAULT_REORDER_POINT,
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_EXPIRY_DATE,
  MAX_PRODUCT_PRICE,
  MAX_PRODUCT_QUANTITY,
  MIN_EXPIRY_DATE,
  PRODUCT_BRAND,
  PRODUCT_NAME_MAX,
  PRODUCT_IMAGE_TYPES,
  SHADE_MAX,
  SKU_LIMIT,
} from "../../lib/constants";
import { apiAssetUrl } from "../../lib/api";
import { batchCodeExample, skuPrefixForCategory } from "../../lib/validation";

function FieldError({ message }) {
  return message ? <span className="field-error">{message}</span> : null;
}

export function ProductModal({
  productModal,
  setProductModal,
  editId,
  shadeFamily,
  form,
  setForm,
  categories,
  saveProduct,
  productPending,
  fieldErrors = {},
}) {
  const skuHint = skuPrefixForCategory(form.category) || "FAC";
  const title = editId ? "Edit product" : shadeFamily ? `Add a shade of ${shadeFamily}` : "Add a new product";
  const needsOpeningBatch = !editId && Number(form.quantity) > 0;
  const selectedImagePreview = React.useMemo(
    () => form.imageFile ? URL.createObjectURL(form.imageFile) : "",
    [form.imageFile],
  );
  const imagePreview = selectedImagePreview || (form.imageUrl ? apiAssetUrl(form.imageUrl) : "");

  React.useEffect(() => () => {
    if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview);
  }, [selectedImagePreview]);

  React.useEffect(() => {
    if (!productModal) return undefined;
    const onKeyDown = (event) => {
      // An in-flight save must not be interrupted by an accidental Escape.
      if (event.key === "Escape" && !productPending) setProductModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [productModal, productPending, setProductModal]);

  return productModal && (
        <div className="modal-shade product-modal-shade" onMouseDown={(e) => {
          if (e.target === e.currentTarget) setProductModal(false);
        }}>
          <div className="product-modal" role="dialog" aria-modal="true" aria-label={title}>
            <div className="modal-head">
              <div>
                <div className="eyebrow"><Sparkles size={12} /> Product details</div>
                <h2>{title}</h2>
              </div>
              <button type="button" className="close-btn" onClick={() => setProductModal(false)}><X size={18} /></button>
            </div>

            <form onSubmit={saveProduct} className="product-form" noValidate>
              <label>
                Product name
                <input
                  value={form.name}
                  maxLength={PRODUCT_NAME_MAX}
                  aria-invalid={Boolean(fieldErrors.name)}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Rose Glow Lip Tint"
                />
                {shadeFamily
                  && <span className="field-hint">Keep the name identical so this shade groups with {shadeFamily}.</span>}
                <FieldError message={fieldErrors.name} />
              </label>
              <label className="product-image-upload">
                {editId ? "Change product image (optional)" : "Product image (optional)"}
                <input
                  type="file"
                  accept={PRODUCT_IMAGE_TYPES.join(",")}
                  aria-invalid={Boolean(fieldErrors.imageFile)}
                  onChange={(event) => {
                    const imageFile = event.target.files?.[0] ?? null;
                    event.currentTarget.value = "";
                    setForm({ ...form, imageFile });
                  }}
                />
                <span className="field-hint">
                  {editId
                    ? "Choose a new image to replace the current one. Leave blank to keep it."
                    : `JPEG, PNG, or WebP; up to ${MAX_PRODUCT_IMAGE_BYTES / (1024 * 1024)} MB.`}
                </span>
                {imagePreview && (
                  <span className="product-image-preview">
                    <img src={imagePreview} alt={form.imageFile ? "Selected product image preview" : "Current product image"} />
                    {form.imageFile && (
                      <button type="button" className="secondary-btn" onClick={() => setForm({ ...form, imageFile: null })}>Clear selection</button>
                    )}
                  </span>
                )}
                {!imagePreview && editId && <span className="field-hint">No image uploaded yet.</span>}
                <FieldError message={fieldErrors.imageFile} />
              </label>
              <div className="form-grid">
                <label>
                  SKU
                  <input
                    value={form.sku}
                    maxLength={SKU_LIMIT}
                    aria-invalid={Boolean(fieldErrors.sku)}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder={`${skuHint}-001`}
                  />
                  <span className="field-hint">Format: {skuHint}-123 (uppercase prefix for this category)</span>
                  <FieldError message={fieldErrors.sku} />
                </label>
                <label>
                  Category
                  <select
                    value={form.category}
                    aria-invalid={Boolean(fieldErrors.category)}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {categories.map((category) => <option key={category}>{category}</option>)}
                  </select>
                  <FieldError message={fieldErrors.category} />
                </label>
              </div>
              <div className="form-grid">
                <label>
                  Shade / Color
                  <input
                    value={form.shade}
                    maxLength={SHADE_MAX}
                    aria-invalid={Boolean(fieldErrors.shade)}
                    onChange={(e) => setForm({ ...form, shade: e.target.value })}
                    placeholder="e.g. Berry Rose"
                  />
                  <FieldError message={fieldErrors.shade} />
                </label>
                <label>
                  Brand
                  <input
                    value={PRODUCT_BRAND}
                    readOnly
                    aria-readonly="true"
                    title="Brand is fixed to Ba'Oré for every product."
                  />
                  <span className="field-hint">Locked to Ba'Oré</span>
                </label>
              </div>
              <div className="form-grid">
                <label>
                  Quantity
                  <input
                    type="number"
                    min="0"
                    max={MAX_PRODUCT_QUANTITY}
                    step="1"
                    inputMode="numeric"
                    value={form.quantity}
                    disabled={Boolean(editId)}
                    title={editId ? "Record a stock movement to change the quantity." : undefined}
                    aria-invalid={Boolean(fieldErrors.quantity)}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    placeholder="0"
                  />
                  <FieldError message={fieldErrors.quantity} />
                </label>
                <label>
                  Unit price (PHP)
                  <input
                    type="number"
                    min="0"
                    max={MAX_PRODUCT_PRICE}
                    step="0.01"
                    inputMode="decimal"
                    value={form.price}
                    aria-invalid={Boolean(fieldErrors.price)}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    placeholder="0.00"
                  />
                  <span className="field-hint">Maximum ₱10,000.00</span>
                  <FieldError message={fieldErrors.price} />
                </label>
              </div>
              {needsOpeningBatch && (
                <>
                  <div className="form-grid">
                    <label>
                      Batch / lot code
                      <input
                        value={form.batchCode}
                        maxLength={15}
                        required
                        aria-invalid={Boolean(fieldErrors.batchCode)}
                        onChange={(e) => setForm({ ...form, batchCode: e.target.value })}
                        placeholder={`e.g. ${batchCodeExample(form.sku.trim())}`}
                      />
                      <span className="field-hint">Format: {batchCodeExample(form.sku.trim())}</span>
                      <FieldError message={fieldErrors.batchCode} />
                    </label>
                    <label>
                      Expiry date
                      <input
                        type="date"
                        value={form.expiryDate}
                        min={MIN_EXPIRY_DATE}
                        max={MAX_EXPIRY_DATE}
                        required
                        aria-invalid={Boolean(fieldErrors.expiryDate)}
                        onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                      />
                      <FieldError message={fieldErrors.expiryDate} />
                    </label>
                  </div>
                  <span className="field-hint">Opening stock is tracked in this batch. Use this product's SKU, then OPEN, then two digits. Dates are limited to 2025 to 2050.</span>
                </>
              )}
              <div className="form-grid">
                <label className="form-grid-full">
                  Reorder point (units)
                  <input
                    type="number"
                    min="0"
                    max={MAX_PRODUCT_QUANTITY}
                    step="1"
                    inputMode="numeric"
                    value={form.reorderPoint}
                    aria-invalid={Boolean(fieldErrors.reorderPoint)}
                    onChange={(e) => setForm({ ...form, reorderPoint: e.target.value })}
                    placeholder={String(DEFAULT_REORDER_POINT)}
                  />
                  <span className="field-hint">Mark as low stock at or below this quantity. Set 0 to disable low-stock status; out-of-stock items still need restocking.</span>
                  <FieldError message={fieldErrors.reorderPoint} />
                </label>
              </div>
              <div className="form-actions">
                <button type="button" className="secondary-btn" onClick={() => setProductModal(false)} disabled={productPending}>Cancel</button>
                <button type="submit" className="primary-btn" disabled={productPending}><Sparkles size={15} /> {editId ? "Save changes" : "Add to inventory"}</button>
              </div>
            </form>
          </div>
        </div>
  );
}
