import React from "react";
import { AlertCircle, ClipboardList, Plus, RefreshCw, Sparkles, X } from "lucide-react";
import { apiAssetUrl, listArchivedProductsRequest, listProductsRequest } from "../../lib/api";
import { DEFAULT_PAGE_SIZE } from "../../lib/constants";
import { PaginationControls } from "../layout/PaginationControls";

/**
 * Product details for one shade, plus every other shade that shares its product name.
 *
 * One catalogue record is one shade/SKU, so "shades of this product" is every record
 * with the same name. The list is ordered emptiest first, which is what makes a
 * per-shade restock decision possible from a single screen. Movement history lives on
 * the Activity screen, where it can be searched across the whole store.
 */
export function ProductDetailModal({ product, isAdmin, productPending, money, stockStatus, onStock, onAddShade, onArchive, onRestore, onClose }) {
  const [shades, setShades] = React.useState([]);
  const [shadesStatus, setShadesStatus] = React.useState("idle");
  const [shadesError, setShadesError] = React.useState("");
  const [shadesPagination, setShadesPagination] = React.useState({ page: 1, pageSize: DEFAULT_PAGE_SIZE, totalItems: 0, totalPages: 0 });
  const [shadesPage, setShadesPage] = React.useState(1);
  const [shadesPageSize, setShadesPageSize] = React.useState(DEFAULT_PAGE_SIZE);
  const [shadesRetry, setShadesRetry] = React.useState(0);

  React.useEffect(() => {
    if (!product) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [product, onClose]);

  React.useEffect(() => {
    setShadesPage(1);
  }, [product?.id]);

  React.useEffect(() => {
    if (!product) return undefined;
    let active = true;
    const request = product.isArchived ? listArchivedProductsRequest : listProductsRequest;
    setShadesStatus("loading");
    setShadesError("");
    setShadesPagination({ page: 1, pageSize: shadesPageSize, totalItems: 0, totalPages: 0 });
    request({ page: shadesPage, pageSize: shadesPageSize, family: product.name }).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setShadesStatus("error");
        setShadesError(result.error);
        return;
      }
      setShades(result.products);
      setShadesPagination(result.pagination);
      setShadesPage(result.pagination.page);
      setShadesStatus("ready");
    });
    return () => {
      active = false;
    };
  }, [product?.id, product?.name, product?.isArchived, shadesPage, shadesPageSize, shadesRetry]);

  if (!product) return null;

  const status = stockStatus(product.quantity, product.reorderPoint);
  const batches = [...(product.batches ?? [])].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  const trackedQuantity = batches.reduce((total, batch) => total + batch.quantity, 0);
  const untrackedQuantity = Math.max(0, product.quantity - trackedQuantity);
  const expiryLabel = (expiryDate) => {
    const expiry = new Date(`${expiryDate}T00:00:00.000Z`);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const daysLeft = Math.ceil((expiry - today) / 86_400_000);
    if (daysLeft < 0) return { text: "Expired", className: "out" };
    if (daysLeft <= 30) return { text: "Expiring soon", className: "low" };
    return { text: "In date", className: "ok" };
  };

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
            {product.isArchived && <span className="stock-pill archived">Archived</span>}
          </div>
          <button type="button" className="close-btn" onClick={onClose} aria-label="Close product details"><X size={18} /></button>
        </div>

        {product.imageUrl && (
          <img
            className="product-detail-image"
            src={apiAssetUrl(product.imageUrl)}
            alt={`${product.name} product`}
          />
        )}

        <div className="detail-grid">
          <div><span>Brand</span><b>{product.brand || "—"}</b></div>
          <div><span>Price</span><b>{money(product.price)}</b></div>
          <div><span>On hand</span><b className={status.className === "ok" ? "" : `qty-${status.className}`}>{product.quantity} <small>pcs</small></b></div>
          <div><span>Reorder at</span><b>{product.reorderPoint} <small>pcs</small></b></div>
          <div><span>Status</span><span className={`stock-pill ${status.className}`}>{status.label}</span></div>
        </div>

        {isAdmin && (
          <div className="archive-detail-action">
            {product.isArchived ? (
              <>
                <span>This product is hidden from active inventory and dashboard totals.</span>
                <button type="button" className="secondary-btn" disabled={productPending} onClick={() => onRestore(product)}>
                  <ClipboardList size={15} /> Restore product
                </button>
              </>
            ) : (
              <button type="button" className="secondary-btn" disabled={productPending} onClick={() => onArchive(product)}>
                Archive product
              </button>
            )}
          </div>
        )}

        <div className="detail-section-head batch-section-head">
          <h3>Batch &amp; expiry <span className="pill-chip">{batches.length}</span></h3>
          <span className="muted">{untrackedQuantity} untracked</span>
        </div>
        {batches.length ? (
          <div className="batch-list">
            {batches.map((batch) => {
              const expiry = expiryLabel(batch.expiryDate);
              return (
                <div className="batch-row" key={`${batch.batchCode}-${batch.expiryDate}`}>
                  <div><strong>{batch.batchCode}</strong><span>Expires {new Date(`${batch.expiryDate}T00:00:00.000Z`).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}</span></div>
                  <span className="batch-quantity">{batch.quantity} pcs</span>
                  <span className={`stock-pill ${expiry.className}`}>{expiry.text}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="batch-empty">No tracked batches yet. Stock added before batch tracking is listed as untracked.</p>
        )}

        <div className="detail-section-head">
          <h3>Shades of this product <span className="pill-chip">{shadesPagination.totalItems}</span></h3>
          {isAdmin && !product.isArchived && (
            <button type="button" className="secondary-btn" onClick={() => onAddShade(product)}>
              <Plus size={15} /> Add shade
            </button>
          )}
        </div>

        {shadesStatus === "loading" && <p className="batch-empty">Loading shades...</p>}
        {shadesStatus === "error" && (
          <p className="batch-empty" role="alert">
            <AlertCircle size={15} /> {shadesError}
            <button type="button" className="secondary-btn" onClick={() => setShadesRetry((retry) => retry + 1)}>
              <RefreshCw size={15} /> Try again
            </button>
          </p>
        )}
        {shadesStatus === "ready" && shades.length === 0 && <p className="batch-empty">No matching shades were found.</p>}
        {shadesStatus === "ready" && shades.length > 0 && <div className="shade-list">
          {shades.map((shade) => {
            const shadeStatus = stockStatus(shade.quantity, shade.reorderPoint);
            return (
              <div className={`shade-row ${shade.id === product.id ? "is-current" : ""}`} key={shade.id}>
                <div className="shade-copy">
                  <strong>{shade.shade || "No shade"}</strong>
                  <span>{shade.sku}{shade.id === product.id ? " · viewing" : ""}</span>
                </div>
                <span className={`shade-qty ${shadeStatus.className === "ok" ? "" : `qty-${shadeStatus.className}`}`}>{shade.quantity} left</span>
                <span className={`stock-pill ${shadeStatus.className}`}>{shadeStatus.label}</span>
                {!product.isArchived && <button
                  type="button"
                  className="product-action"
                  aria-label={`Update stock for ${product.name} ${shade.shade || "unshaded"}`}
                  title="Update stock for this shade"
                  onClick={() => onStock(shade)}
                >
                  <ClipboardList size={15} /><span>Stock</span>
                </button>}
              </div>
            );
          })}
        </div>}
        {shadesStatus === "ready" && shadesPagination.totalPages > 0 && (
          <PaginationControls
            pagination={shadesPagination}
            onPageChange={setShadesPage}
            onPageSizeChange={(size) => { setShadesPage(1); setShadesPageSize(size); }}
          />
        )}
      </div>
    </div>
  );
}
