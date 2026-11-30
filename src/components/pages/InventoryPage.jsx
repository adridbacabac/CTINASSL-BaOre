import React from "react";
import { ClipboardList, Download, Package, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { catalogView, inventorySortOptions, partitionByAvailability, productsToCsv, sortInventory } from "../../lib/products";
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

function ProductCard({ item, index, isAdmin, money, stockStatus, soldOut, productPending, movementPending, openMovement, openEditProduct, deleteProduct, openProductDetail }) {
  const status = stockStatus(item.quantity);
  const image = productImageFor(item);
  const quantityClass = status.className === "ok" ? "" : `qty-${status.className}`;
  const shadeLabel = item.shade ? ` ${item.shade}` : "";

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
      className={`product-card ${soldOut ? "is-out" : ""}`}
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
          <span className={`stock-pill ${status.className}`}>{status.label}</span>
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
        <div className="product-card-actions" aria-label={`Actions for ${item.name}`}>
          <button type="button" className="product-action product-action-stock" aria-label={`Update stock for ${item.name}${shadeLabel}`} title={isAdmin ? "Update stock" : "Record stock in or stock out"} disabled={productPending || movementPending} onClick={(event) => { event.stopPropagation(); openMovement(item); }}>
            <ClipboardList size={15} /><span>Stock</span>
          </button>
          {isAdmin && (
            <>
              <button type="button" className="product-action" aria-label={`Edit ${item.name}${shadeLabel}`} title="Edit product" disabled={productPending || movementPending} onClick={(event) => { event.stopPropagation(); openEditProduct(item); }}>
                <Pencil size={15} /><span>Edit</span>
              </button>
              <button type="button" className="product-action product-action-danger" aria-label={`Delete ${item.name}${shadeLabel}`} title="Delete product" disabled={productPending || movementPending} onClick={(event) => { event.stopPropagation(); deleteProduct(item); }}>
                <Trash2 size={15} /><span>Delete</span>
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export function InventoryPage({ isAdmin, openAddProduct, openProductDetail, items, productsStatus, productsError, productPending, movementPending, loadProducts, money, filteredItems, search, setSearch, filter, setFilter, categories, stockStatus, openMovement, openEditProduct, deleteProduct }) {
  const [stockFilter, setStockFilter] = React.useState("all");
  const [sortBy, setSortBy] = React.useState("newest");
  const visibleItems = sortInventory(
    filteredItems.filter((item) => stockFilter === "all" || stockStatus(item.quantity).className === stockFilter),
    sortBy,
  );
  const catalogState = catalogView(productsStatus, items);
  const { available, outOfStock } = partitionByAvailability(visibleItems);

  function exportCsv() {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(`baore-inventory-${stamp}.csv`, productsToCsv(visibleItems));
  }

  function renderCard(item, index, soldOut) {
    return (
      <ProductCard
        key={item.id}
        item={item}
        index={index}
        isAdmin={isAdmin}
        money={money}
        stockStatus={stockStatus}
        soldOut={soldOut}
        productPending={productPending}
        movementPending={movementPending}
        openMovement={openMovement}
        openEditProduct={openEditProduct}
        deleteProduct={deleteProduct}
        openProductDetail={openProductDetail}
      />
    );
  }

  return (
    <>
      <section className="content-card inventory-card">
        <div className="card-head">
          <div>
            <h3>All products</h3>
            <p>{isAdmin ? "Your complete Ba'Oré cosmetics catalogue." : "Quantities you can sell from today."}</p>
          </div>
          <div className="card-head-tools">
            <span className="pill-chip">{visibleItems.length} products</span>
            <button type="button" className="secondary-btn" onClick={exportCsv} disabled={productsStatus !== "ready" || visibleItems.length === 0} title="Download the products shown as a CSV file">
              <Download size={15} /> Export CSV
            </button>
            {isAdmin && <button type="button" className="primary-btn inventory-add-btn" onClick={openAddProduct} disabled={productsStatus !== "ready" || productPending}><Plus size={15} /> Add product</button>}
          </div>
        </div>

        <div className="toolbar inventory-toolbar">
          <label className="search-box">
            <Search size={16} />
            <input aria-label="Search products" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search product, shade, or SKU..." />
          </label>
          <label className="inventory-filter">
            <span>Category</span>
            <select aria-label="Filter by category" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option>All categories</option>
              {categories.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <label className="inventory-filter">
            <span>Stock status</span>
            <select aria-label="Filter by stock status" value={stockFilter} onChange={(e) => setStockFilter(e.target.value)}>
              <option value="all">All stock</option>
              <option value="ok">In stock</option>
              <option value="low">Low stock</option>
              <option value="out">Out of stock</option>
            </select>
          </label>
          <label className="inventory-filter">
            <span>Sort by</span>
            <select aria-label="Sort products" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              {inventorySortOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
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
            <span>{productsError}</span>
            <button type="button" className="secondary-btn" onClick={loadProducts}><RefreshCw size={15} /> Try again</button>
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
                <strong>{items.length ? "No products found" : "No products yet"}</strong>
                <span>{items.length ? "Try another search, category, or stock status." : "The catalogue is empty."}</span>
              </div>
            )}

            <div className="table-footer">
              <span>Showing <b>{visibleItems.length}</b> of <b>{items.length}</b> products{outOfStock.length > 0 ? ` · ${outOfStock.length} sold out` : ""}</span>
              <span><span className="live-dot" /> Saved to the store server</span>
            </div>
          </>
        )}
      </section>
    </>
  );
}
