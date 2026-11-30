import React from "react";
import { PAGE_SIZES } from "../../lib/constants";

export function PaginationControls({ pagination, onPageChange, onPageSizeChange }) {
  if (!pagination) return null;
  const { page, pageSize, totalItems, totalPages } = pagination;
  const visiblePages = Math.max(totalPages, 1);
  const firstItem = totalItems ? (page - 1) * pageSize + 1 : 0;
  const lastItem = Math.min(page * pageSize, totalItems);

  return (
    <div className="pagination-controls">
      <span>Showing <b>{firstItem}–{lastItem}</b> of <b>{totalItems}</b></span>
      <div className="pagination-actions">
        <label>
          Rows per page
          <select value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))}>
            {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <button type="button" className="secondary-btn" onClick={() => onPageChange(page - 1)} disabled={page <= 1}>
          Previous
        </button>
        <span>Page {page} of {visiblePages}</span>
        <button type="button" className="secondary-btn" onClick={() => onPageChange(page + 1)} disabled={!totalPages || page >= totalPages}>
          Next
        </button>
      </div>
    </div>
  );
}
