import React from "react";
import { Sparkles, X } from "lucide-react";
import { MAX_PRODUCT_PRICE, MAX_PRODUCT_QUANTITY, PRODUCT_BRAND, PRODUCT_NAME_MAX, SHADE_MAX, SKU_LIMIT } from "../../lib/constants";
import { skuPrefixForCategory } from "../../lib/validation";

function FieldError({ message }) {
  return message ? <span className="field-error">{message}</span> : null;
}

export function ProductModal({
  productModal,
  setProductModal,
  editId,
  shadeFamily,
  nameSuggestions = [],
  form,
  setForm,
  categories,
  saveProduct,
  productPending,
  fieldErrors = {},
}) {
  const skuHint = skuPrefixForCategory(form.category) || "FAC";
  const title = editId ? "Edit product" : shadeFamily ? `Add a shade of ${shadeFamily}` : "Add a new product";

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
        <div className="modal-shade" onMouseDown={(e) => {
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
                  list="product-name-options"
                  aria-invalid={Boolean(fieldErrors.name)}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Rose Glow Lip Tint"
                />
                <datalist id="product-name-options">
                  {nameSuggestions.map((name) => <option key={name} value={name} />)}
                </datalist>
                {shadeFamily
                  ? <span className="field-hint">Keep the name identical so this shade groups with {shadeFamily}.</span>
                  : nameSuggestions.length > 0 && <span className="field-hint">Start typing to reuse an existing product name and add another shade.</span>}
                <FieldError message={fieldErrors.name} />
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
              <div className="form-actions">
                <button type="button" className="secondary-btn" onClick={() => setProductModal(false)} disabled={productPending}>Cancel</button>
                <button type="submit" className="primary-btn" disabled={productPending}><Sparkles size={15} /> {editId ? "Save changes" : "Add to inventory"}</button>
              </div>
            </form>
          </div>
        </div>
  );
}
