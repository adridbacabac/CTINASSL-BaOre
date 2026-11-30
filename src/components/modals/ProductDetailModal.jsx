import React from "react";
import { ClipboardList, Plus, Sparkles, X } from "lucide-react";
import { shadesOfProduct } from "../../lib/products";

/**
 * Product details for one shade, plus every other shade that shares its product name.
 *
 * One catalogue record is one shade/SKU, so "shades of this product" is every record
 * with the same name. The list is ordered emptiest first, which is what makes a
 * per-shade restock decision possible from a single screen. Movement history lives on
 * the Activity screen, where it can be searched across the whole store.
 */
export function ProductDetailModal({ product, items, isAdmin, money, stockStatus, onStock, onAddShade, onClose }) {
  React.useEffect(() => {
    if (!product) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const shades = shadesOfProduct(items, product);
  const status = stockStatus(product.quantity);

  return (
    <div className="modal-shade" onMouseDown={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}>
      <div className="product-modal detail-modal" role="dialog" aria-modal="true" aria-label={`${product.name} details`}>
        <div className="modal-head">
          <div>
            <div className="eyebrow"><Sparkles size={12} /> {product.category}</div>
            <h2>{product.name}</h2>
            <p className="muted">{product.shade || "No shade"} · {product.sku}</p>
          </div>
          <button type="button" className="close-btn" onClick={onClose} aria-label="Close product details"><X size={18} /></button>
        </div>

        <div className="detail-grid">
          <div><span>Brand</span><b>{product.brand || "—"}</b></div>
          <div><span>Price</span><b>{money(product.price)}</b></div>
          <div><span>On hand</span><b className={status.className === "ok" ? "" : `qty-${status.className}`}>{product.quantity} <small>pcs</small></b></div>
          <div><span>Status</span><span className={`stock-pill ${status.className}`}>{status.label}</span></div>
        </div>

        <div className="detail-section-head">
          <h3>Shades of this product <span className="pill-chip">{shades.length}</span></h3>
          {isAdmin && (
            <button type="button" className="secondary-btn" onClick={() => onAddShade(product)}>
              <Plus size={15} /> Add shade
            </button>
          )}
        </div>

        <div className="shade-list">
          {shades.map((shade) => {
            const shadeStatus = stockStatus(shade.quantity);
            return (
              <div className={`shade-row ${shade.id === product.id ? "is-current" : ""}`} key={shade.id}>
                <div className="shade-copy">
                  <strong>{shade.shade || "No shade"}</strong>
                  <span>{shade.sku}{shade.id === product.id ? " · viewing" : ""}</span>
                </div>
                <span className={`shade-qty ${shadeStatus.className === "ok" ? "" : `qty-${shadeStatus.className}`}`}>{shade.quantity} left</span>
                <span className={`stock-pill ${shadeStatus.className}`}>{shadeStatus.label}</span>
                <button
                  type="button"
                  className="product-action"
                  aria-label={`Update stock for ${product.name} ${shade.shade || "unshaded"}`}
                  title="Update stock for this shade"
                  onClick={() => onStock(shade)}
                >
                  <ClipboardList size={15} /><span>Stock</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
