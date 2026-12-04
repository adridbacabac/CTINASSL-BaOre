import React from "react";
import { Archive, ClipboardList, Download, Package, Pencil, Plus, RefreshCw, RotateCcw, Search } from "lucide-react";
import { apiAssetUrl, listAllProductsRequest } from "../../lib/api";
import { catalogView, expiryStatus, partitionByAvailability, productsToCsv } from "../../lib/products";
import { DEFAULT_PAGE_SIZE } from "../../lib/constants";
import { PaginationControls } from "../layout/PaginationControls";
import cloudNineBlushImage from "../../Product Images/Cloud Nine Blush.png";
import dewyGlowFoundationImage from "../../Product Images/Dewy Glow Foundation.png";
import lashMuseMascaraImage from "../../Product Images/Lash Muse Mascara.png";
import petalShineLipGlossImage from "../../Product Images/Petal Shine Lip Gloss.png";
import sculptDefineContourImage from "../../Product Images/Sculpt & Define Contour.png";
import silkTouchSettingPowderImage from "../../Product Images/Silk Touch Setting Powder.png";
import starlitEyeshadowPaletteImage from "../../Product Images/Starlit Eyeshadow Palette.png";
import velvetMatteLipstickImage from "../../Product Images/Velvet Matte Lipstick.png";

// Photographs are matched by SKU first and product name second. Matching by name means
// a new shade of an existing product inherits the family photograph automatically,
// while the SKU entry keeps the picture after a rename.
const productImagesBySku = {
  "CHK-003": cloudNineBlushImage,
  "FAC-002": dewyGlowFoundationImage,
  "EYE-004": lashMuseMascaraImage,
  "LIP-006": petalShineLipGlossImage,
  "CHK-008": sculptDefineContourImage,
  "FAC-005": silkTouchSettingPowderImage,
  "EYE-007": starlitEyeshadowPaletteImage,
  "LIP-001": velvetMatteLipstickImage,
};

const productImagesByName = {
  "Cloud Nine Blush": cloudNineBlushImage,
  "Dewy Glow Foundation": dewyGlowFoundationImage,
  "Lash Muse Mascara": lashMuseMascaraImage,
  "Petal Shine Lip Gloss": petalShineLipGlossImage,
  "Sculpt & Define Contour": sculptDefineContourImage,
  "Silk Touch Setting Powder": silkTouchSettingPowderImage,
  "Starlit Eyeshadow Palette": starlitEyeshadowPaletteImage,
  "Velvet Matte Lipstick": velvetMatteLipstickImage,
};

function productImageFor(item) {
  if (item.imageUrl) return apiAssetUrl(item.imageUrl);
  return productImagesBySku[item.sku] ?? productImagesByName[item.name] ?? null;
}

/** Hands the browser a CSV file without needing a round trip to the API. */
function downloadCsv(filename, csv) {
  // The byte-order mark keeps Excel from mangling Ba'Oré and accented shade names.
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function ProductCard({ item, index, isAdmin, archiveView, money, stockStatus, soldOut, productPending, movementPending, openMovement, openEditProduct, archiveProduct, restoreProduct, openProductDetail }) {
  const status = stockStatus(item.quantity, item.reorderPoint);
  const image = productImageFor(item);
  const quantityClass = status.className === "ok" ? "" : `qty-${status.className}`;
  const shadeLabel = item.shade ? ` ${item.shade}` : "";
  const expiry = expiryStatus(item.batches);
  const nextExpiryDate = expiry.nextExpiryDate ? new Date(`${expiry.nextExpiryDate}T00:00:00.000Z`) : null;

  // The whole card opens the detail view, so every action button has to stop the
  // click from bubbling or the modal would open behind the action the person chose.
  function handleKeyDown(event) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openProductDetail(item);
    }
  }

  return (
    <article
      className={`product-card ${soldOut ? "is-out" : ""} ${archiveView ? "is-archived" : ""}`}
      role="button"
      tabIndex={0}
      aria-label={`Open details for ${item.name}${shadeLabel}`}
      title="Open product details"
      onClick={() => openProductDetail(item)}
      onKeyDown={handleKeyDown}
    >
      <div className={`product-art product-art-${index % 4}`} aria-label={image ? `${item.name} product image` : "Product image unavailable"} role="img">
        {image ? (
          <img className="product-art-image" src={image} alt={item.name} loading="lazy" decoding="async" />
        ) : (
          <>
            <span className="product-art-frame" />
            <span className="product-art-monogram">B</span>
            <span>IMAGE UNAVAILABLE</span>
          </>
        )}
      </div>
      <div className="product-card-content">
        <div className="product-card-heading">
          <div>
            <span className="product-category">{item.category}</span>
            <h4>{item.name}</h4>
          </div>
          <div className="product-card-status">
            {archiveView && <span className="stock-pill archived">Archived</span>}
            <span className={`stock-pill ${status.className}`}>{status.label}</span>
            {expiry.expiredUnits > 0 && (
              <span className="stock-pill expired" title={`${expiry.expiredUnits} unit(s) past their expiry date`}>Expired</span>
            )}
            {expiry.expiringSoonUnits > 0 && (
              <span className="stock-pill expiring" title={`${expiry.expiringSoonUnits} unit(s) expire within 30 days`}>Expiring soon</span>
            )}
          </div>
        </div>
        <div className="product-card-meta">
          <span>SKU <b>{item.sku}</b></span>
          {item.shade && <span>Shade <b>{item.shade}</b></span>}
          {item.brand && <span>Brand <b>{item.brand}</b></span>}
        </div>
        <div className="product-card-values">
          <div><span>Price</span><b>{money(item.price)}</b></div>
          <div>
            <span>Quantity</span>
            <b className={quantityClass}>{item.quantity} <small>{status.className === "ok" ? "pcs" : "left"}</small></b>
          </div>
        </div>
        {nextExpiryDate && (
          <div className="product-expiry-summary">
            <span>Next expiry</span>
            <b>{nextExpiryDate.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}</b>
            {expiry.expiredUnits > 0 && <span className="expiry-flag expired">{expiry.expiredUnits} expired</span>}
            {expiry.expiringSoonUnits > 0 && <span className="expiry-flag soon">{expiry.expiringSoonUnits} expiring soon</span>}
          </div>
        )}
        <div className="product-card-actions" aria-label={`Actions for ${item.name}`}>
          {!archiveView && (
            <button type="button" className="product-action product-action-stock" aria-label={`Update stock for ${item.name}${shadeLabel}`} title={isAdmin ? "Update stock" : "Record stock in or stock out"} disabled={productPending || movementPending} onClick={(event) => { event.stopPropagation(); openMovement(item); }}>
              <ClipboardList size={15} /><span>Stock</span>
            </button>
          )}
          {isAdmin && (
            archiveView ? (
              <button type="button" className="product-action" aria-label={`Restore ${item.name}${shadeLabel}`} title="Restore to active inventory" disabled={productPending} onClick={(event) => { event.stopPropagation(); restoreProduct(item); }}>
                <RotateCcw size={15} /><span>Restore</span>
              </button>
            ) : (
            <>
              <button type="button" className="product-action" aria-label={`Edit ${item.name}${shadeLabel}`} title="Edit product" disabled={productPending || movementPending} onClick={(event) => { event.stopPropagation(); openEditProduct(item); }}>
                <Pencil size={15} /><span>Edit</span>
              </button>
              <button type="button" className="product-action" aria-label={`Archive ${item.name}${shadeLabel}`} title="Archive product" disabled={productPending || movementPending} onClick={(event) => { event.stopPropagation(); archiveProduct(item); }}>
                <Archive size={15} /><span>Archive</span>
              </button>
            </>
            )
          )}
        </div>
      </div>
    </article>
  );
}

export function InventoryPage({
  isAdmin,
  openAddProduct,
  openProductDetail,
  items,
  archivedItems,
  productsStatus,
  productsError,
  productPagination,
  archivedProductsStatus,
  archivedProductsError,
  archivedPagination,
  loadProducts,
  loadArchivedProducts,
  archiveView,
  setArchiveView,
  productPending,
  movementPending,
  money,
  search,
  setSearch,
  filter,
  setFilter,
  categories,
  stockStatus,
  openMovement,
  openEditProduct,
  archiveProduct,
  restoreProduct,
}) {
  const [stockFilter, setStockFilter] = React.useState("all");
  const [expiryFilter, setExpiryFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(DEFAULT_PAGE_SIZE);
  const [requestSearch, setRequestSearch] = React.useState(search);
  React.useEffect(() => {
    const timer = setTimeout(() => setRequestSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const apiStockStatus = { ok: "in_stock", low: "low_stock", out: "out_of_stock" }[stockFilter];
  const requestQuery = {
    page,
    pageSize,
    search: requestSearch.trim(),
    ...(filter === "All categories" ? {} : { category: filter }),
    ...(apiStockStatus ? { stockStatus: apiStockStatus } : {}),
    ...(expiryFilter === "all" ? {} : { expiry: expiryFilter }),
  };
  const filtersActive = Boolean(requestSearch) || filter !== "All categories" || stockFilter !== "all" || expiryFilter !== "all";
  React.useEffect(() => {
    let active = true;
    const load = archiveView ? loadArchivedProducts : loadProducts;
    load(requestQuery).then((pagination) => {
      if (active && pagination?.page && pagination.page !== page) setPage(pagination.page);
    });
    return () => {
      active = false;
    };
  }, [archiveView, expiryFilter, filter, loadArchivedProducts, loadProducts, page, pageSize, requestSearch, stockFilter]);

  const sourceItems = archiveView ? archivedItems : items;
  const sourceStatus = archiveView ? archivedProductsStatus : productsStatus;
  const sourceError = archiveView ? archivedProductsError : productsError;
  const pagination = archiveView ? archivedPagination : productPagination;
  const visibleItems = sourceItems;
  const catalogState = catalogView(sourceStatus, sourceItems);
  const { available, outOfStock } = partitionByAvailability(visibleItems);

  const [exportState, setExportState] = React.useState({ pending: false, error: "" });

  async function exportCsv() {
    if (exportState.pending) return;
    setExportState({ pending: true, error: "" });
    const { page: _page, pageSize: _pageSize, ...filters } = requestQuery;
    const result = await listAllProductsRequest(filters, { archived: archiveView });
    if (!result.ok) {
      setExportState({ pending: false, error: result.error || "Could not export the inventory." });
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const name = archiveView ? "baore-archived-products" : "baore-inventory";
    downloadCsv(`${name}-${stamp}.csv`, productsToCsv(result.products));
    setExportState({ pending: false, error: "" });
  }

  function renderCard(item, index, soldOut) {
    return (
      <ProductCard
        key={item.id}
        item={item}
        index={index}
        isAdmin={isAdmin}
        archiveView={archiveView}
        money={money}
        stockStatus={stockStatus}
        soldOut={soldOut}
        productPending={productPending}
        movementPending={movementPending}
        openMovement={openMovement}
        openEditProduct={openEditProduct}
        archiveProduct={archiveProduct}
        restoreProduct={restoreProduct}
        openProductDetail={openProductDetail}
      />
    );
  }

  return (
    <>
      <section className="content-card inventory-card">
        <div className="card-head">
          <div>
            <h3>{archiveView ? "Archived products" : "All products"}</h3>
            <p>{archiveView ? "Inactive products, retained for recovery and history." : isAdmin ? "Your complete Ba'Oré cosmetics catalogue." : "Quantities you can sell from today."}</p>
          </div>
          <div className="card-head-tools">
            <span className="pill-chip">{pagination.totalItems} products</span>
            {isAdmin && (
              <button type="button" className="secondary-btn" onClick={() => { setPage(1); setArchiveView(!archiveView); }} disabled={productPending}>
                {archiveView ? <Package size={15} /> : <Archive size={15} />}
                {archiveView ? "Active inventory" : "Archived"}
              </button>
            )}
            <button type="button" className="secondary-btn" onClick={exportCsv} disabled={exportState.pending || sourceStatus !== "ready" || visibleItems.length === 0} title="Download every product matching the current search and filters as a CSV file">
              <Download size={15} /> {exportState.pending ? "Exporting…" : "Export CSV"}
            </button>
            {isAdmin && !archiveView && <button type="button" className="primary-btn inventory-add-btn" onClick={openAddProduct} disabled={productsStatus !== "ready" || productPending}><Plus size={15} /> Add product</button>}
          </div>
        </div>

        {exportState.error && <p className="form-error" role="alert">{exportState.error}</p>}

        <div className="toolbar inventory-toolbar">
          <label className="search-box">
            <Search size={16} />
            <input aria-label="Search products" value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} placeholder="Search product, shade, or SKU..." />
          </label>
          <label className="inventory-filter">
            <span>Category</span>
            <select aria-label="Filter by category" value={filter} onChange={(e) => { setPage(1); setFilter(e.target.value); }}>
              <option>All categories</option>
              {categories.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <label className="inventory-filter">
            <span>Stock status</span>
            <select aria-label="Filter by stock status" value={stockFilter} onChange={(e) => { setPage(1); setStockFilter(e.target.value); }}>
              <option value="all">All stock</option>
              <option value="ok">In stock</option>
              <option value="low">Low stock</option>
              <option value="out">Out of stock</option>
            </select>
          </label>
          <label className="inventory-filter">
            <span>Expiry</span>
            <select aria-label="Filter by expiry" value={expiryFilter} onChange={(e) => { setPage(1); setExpiryFilter(e.target.value); }}>
              <option value="all">All expiry dates</option>
              <option value="attention">Expired or expiring soon</option>
              <option value="expiring_soon">Expiring within 30 days</option>
              <option value="expired">Expired</option>
            </select>
          </label>
        </div>

        {catalogState === "loading" && (
          <div className="empty-state">
            <Package size={26} />
            <strong>Loading products</strong>
            <span>Fetching the catalogue from the store server.</span>
          </div>
        )}
        {catalogState === "error" && (
          <div className="empty-state">
            <Package size={26} />
            <strong>Products could not be loaded</strong>
            <span>{sourceError}</span>
            <button type="button" className="secondary-btn" onClick={() => (archiveView ? loadArchivedProducts(requestQuery) : loadProducts(requestQuery))}><RefreshCw size={15} /> Try again</button>
          </div>
        )}
        {catalogState !== "loading" && catalogState !== "error" && (
          <>
            {visibleItems.length ? (
              <>
                {available.length > 0 && (
                  <div className="inventory-grid">
                    {available.map((item, index) => renderCard(item, index, false))}
                  </div>
                )}
                {available.length > 0 && outOfStock.length > 0 && (
                  <div className="inventory-divider" role="separator" aria-label="Out of stock products">
                    <span>Out of Stock</span>
                  </div>
                )}
                {outOfStock.length > 0 && (
                  <div className="inventory-grid">
                    {outOfStock.map((item, index) => renderCard(item, index, true))}
                  </div>
                )}
              </>
            ) : (
              <div className="empty-state inventory-empty">
                <Package size={26} />
                <strong>{filtersActive ? "No products found" : archiveView ? "No archived products" : "No products yet"}</strong>
                <span>{filtersActive ? "Try another search, category, stock status, or expiry filter." : archiveView ? "Products you archive will be kept here and can be restored." : "The catalogue is empty."}</span>
              </div>
            )}

            <PaginationControls
              pagination={pagination}
              onPageChange={setPage}
              onPageSizeChange={(size) => { setPage(1); setPageSize(size); }}
            />
          </>
        )}
      </section>
    </>
  );
}
