import React from "react";
import { History, RefreshCw, Search, Sparkles } from "lucide-react";
import { movementStaff } from "../../lib/accounts";
import { activityView, movementProductLabel } from "../../lib/products";
import { DEFAULT_PAGE_SIZE } from "../../lib/constants";
import { PaginationControls } from "../layout/PaginationControls";

export function ActivityPage({
  movements,
  movementsStatus,
  movementsError,
  movementsPagination,
  loadMovements,
  accounts,
  currentUser,
  movementDelta,
  movementLabel,
  auditEntries,
  auditStatus,
  auditError,
  auditPagination,
  loadAudit,
}) {
  const [search, setSearch] = React.useState("");
  const [requestSearch, setRequestSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(DEFAULT_PAGE_SIZE);
  React.useEffect(() => {
    const timer = setTimeout(() => setRequestSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);
  React.useEffect(() => {
    let active = true;
    loadMovements({ page, pageSize, search: requestSearch.trim() }).then((pagination) => {
      if (active && pagination?.page && pagination.page !== page) setPage(pagination.page);
    });
    return () => {
      active = false;
    };
  }, [loadMovements, page, pageSize, requestSearch]);
  React.useEffect(() => {
    loadAudit({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
  }, []);
  const view = activityView(movementsStatus, movements);
  const searching = search.trim().length > 0;

  return (
    <div className="page-stack">
          <section className="content-card inventory-card page-block">
            <div className="card-head">
              <div>
                <div className="eyebrow"><Sparkles size={12} /> stock movements</div>
                <h3>Who changed the shelf</h3>
                <p>Restocks, sales, adjustments, and returns, tied to the person who recorded them.</p>
              </div>
              {(view === "ready" || view === "empty") && (
                <span className="pill-chip">
                  {movementsPagination.totalItems} records
                </span>
              )}
            </div>

            <div className="toolbar inventory-toolbar">
              <label className="search-box">
                <Search size={16} />
                <input
                  aria-label="Search stock movements"
                  value={search}
                  onChange={(e) => { setPage(1); setSearch(e.target.value); }}
                  placeholder="Search product, SKU, type, or note..."
                />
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
                <button type="button" className="secondary-btn" onClick={() => loadMovements({ page, pageSize, search: requestSearch.trim() })}><RefreshCw size={15} /> Try again</button>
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
                      <th>Batch / expiry</th>
                      <th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map((movement) => {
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
                          <td>
                            {(movement.batchAllocations ?? []).length
                              ? movement.batchAllocations.map((allocation, index) => (
                                <span className="movement-batch" key={`${allocation.batchCode ?? "untracked"}-${allocation.expiryDate ?? ""}-${index}`}>
                                  {allocation.batchCode || "Untracked"}{allocation.expiryDate ? ` · exp ${allocation.expiryDate}` : ""} ({allocation.quantity})
                                </span>
                              ))
                              : "—"}
                          </td>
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
                <strong>{searching ? "No movements match your search" : "No stock movements yet"}</strong>
                <span>{searching ? "Try a product name, SKU, movement type, or note." : "Sales, restocks, and adjustments will be listed here."}</span>
              </div>
            )}
            {view !== "loading" && view !== "error" && (
              <PaginationControls
                pagination={movementsPagination}
                onPageChange={setPage}
                onPageSizeChange={(size) => { setPage(1); setPageSize(size); }}
              />
            )}
          </section>
          <section className="content-card inventory-card page-block">
            <div className="card-head">
              <div>
                <div className="eyebrow"><Sparkles size={12} /> audit log</div>
                <h3>Admin actions</h3>
                <p>Product and account changes, recorded with the person who made them. Stock changes stay in the table above.</p>
              </div>
              {auditPagination && <span className="pill-chip">{auditPagination.totalItems} entries</span>}
            </div>
            {auditStatus === "loading" && (
              <div className="empty-state"><History size={26} /><strong>Loading audit history</strong></div>
            )}
            {auditStatus === "error" && (
              <div className="empty-state"><History size={26} /><strong>Audit history could not be loaded</strong><span>{auditError}</span><button type="button" className="secondary-btn" onClick={() => loadAudit()}><RefreshCw size={15} /> Try again</button></div>
            )}
            {auditStatus === "ready" && (
              auditEntries.length === 0 ? (
                <div className="empty-state"><History size={26} /><strong>No audit entries yet</strong><span>Account and product changes will appear here.</span></div>
              ) : (
                <div className="table-wrap">
                  <table className="inventory-table">
                    <thead><tr><th>When</th><th>Staff</th><th>Action</th><th>Details</th></tr></thead>
                    <tbody>
                      {auditEntries.map((entry) => (
                        <tr key={entry.id}>
                          <td>{entry.createdAt ? new Date(entry.createdAt).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—"}</td>
                          <td>{entry.actorName}<br /><span>{entry.actorRole}</span></td>
                          <td><span className="category-tag">{entry.action.replaceAll("_", " ")}</span></td>
                          <td>{entry.summary}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
            {auditStatus === "ready" && <PaginationControls pagination={auditPagination} onPageChange={(page) => loadAudit({ page, pageSize: auditPagination.pageSize })} onPageSizeChange={(pageSize) => loadAudit({ page: 1, pageSize })} />}
          </section>
    </div>
  );
}
