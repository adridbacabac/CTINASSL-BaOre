import React from "react";
import { History, RefreshCw, Search, Sparkles } from "lucide-react";
import { movementStaff } from "../../lib/accounts";
import { activityView, filterMovements, movementProductLabel, movementProductOptions } from "../../lib/products";

export function ActivityPage({ movements, movementsStatus, movementsError, loadMovements, accounts, currentUser, movementDelta, movementLabel }) {
  const [search, setSearch] = React.useState("");
  const [productFilter, setProductFilter] = React.useState("all");
  const productOptions = React.useMemo(() => movementProductOptions(movements), [movements]);
  const visibleMovements = filterMovements(movements, search, productFilter);
  const view = activityView(movementsStatus, visibleMovements);
  const filtering = search.trim().length > 0 || productFilter !== "all";

  return (
          <section className="content-card inventory-card page-block">
            <div className="card-head">
              <div>
                <div className="eyebrow"><Sparkles size={12} /> stock movements</div>
                <h3>Who changed the shelf</h3>
                <p>Restocks, sales, adjustments, and returns, tied to the person who recorded them.</p>
              </div>
              {(view === "ready" || view === "empty") && (
                <span className="pill-chip">
                  {filtering ? `${visibleMovements.length} of ${movements.length}` : movements.length} records
                </span>
              )}
            </div>

            <div className="toolbar inventory-toolbar">
              <label className="search-box">
                <Search size={16} />
                <input
                  aria-label="Search stock movements"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search product, SKU, type, or note..."
                />
              </label>
              <label className="inventory-filter">
                <span>Product</span>
                <select aria-label="Filter by product" value={productFilter} onChange={(e) => setProductFilter(e.target.value)}>
                  <option value="all">All products</option>
                  {productOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                </select>
              </label>
            </div>

            {view === "loading" ? (
              <div className="empty-state">
                <History size={26} />
                <strong>Loading activity</strong>
                <span>Fetching stock movements from the store server.</span>
              </div>
            ) : view === "error" ? (
              <div className="empty-state">
                <History size={26} />
                <strong>Activity could not be loaded</strong>
                <span>{movementsError}</span>
                <button type="button" className="secondary-btn" onClick={loadMovements}><RefreshCw size={15} /> Try again</button>
              </div>
            ) : view === "ready" ? (
              <div className="table-wrap">
                <table className="inventory-table">
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Staff</th>
                      <th>Product</th>
                      <th>Type</th>
                      <th>Change</th>
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleMovements.map((movement) => {
                      const product = movementProductLabel(movement);
                      const staff = movementStaff(movement, accounts, currentUser);
                      const delta = movementDelta(movement);
                      return (
                        <tr key={movement.id}>
                          <td>{new Date(movement.createdAt).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
                          <td>{staff?.name || "Unknown"}</td>
                          <td>
                            <div className="product-cell">
                              <div>
                                <strong>{product.name}</strong>
                                {product.sku ? <span>{product.sku}</span> : null}
                              </div>
                            </div>
                          </td>
                          <td><span className="category-tag">{movementLabel(movement.type)}</span></td>
                          <td className={delta < 0 ? "warn-text" : "price-cell"}>{delta > 0 ? `+${delta}` : delta}</td>
                          <td>{movement.note || "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">
                <History size={26} />
                <strong>{movements.length ? "No movements match your filters" : "No stock movements yet"}</strong>
                <span>{movements.length ? "Try another product, search term, or movement type." : "Sales, restocks, and adjustments will be listed here."}</span>
              </div>
            )}
          </section>
  );
}
