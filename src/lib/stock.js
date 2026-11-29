import { LOW_STOCK } from "./constants.js";

export function stockBand(quantity) {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) return "out";
  if (qty <= LOW_STOCK) return "low";
  return "in";
}

export function stockStatus(quantity) {
  const band = stockBand(quantity);
  if (band === "out") return { label: "Out of stock", className: "out" };
  if (band === "low") return { label: "Low stock", className: "low" };
  return { label: "In stock", className: "ok" };
}

export function lowStockProducts(products) {
  return products.filter((product) => stockBand(product.quantity) === "low");
}

/**
 * Everything that needs attention: sold out (0) and low stock (1–5), emptiest first.
 *
 * The dashboard's "needs a little love" list uses this, so a sold-out product can no
 * longer disappear from the restock story. The stat cards still count the two bands
 * separately, so "Low stock" (1–5) and "Out of stock" (0) never double-count.
 */
export function needsRestockProducts(products) {
  return products
    .filter((product) => {
      const band = stockBand(product.quantity);
      return band === "low" || band === "out";
    })
    .sort((a, b) => Number(a.quantity) - Number(b.quantity) || a.name.localeCompare(b.name));
}

export function catalogueTotals(products) {
  return products.reduce((totals, product) => {
    const units = Number(product.quantity);
    const price = Number(product.price);
    const quantity = Number.isFinite(units) ? units : 0;
    const pesos = Number.isFinite(price) ? price : 0;
    totals.productCount += 1;
    totals.totalUnits += quantity;
    totals.inventoryValue += quantity * pesos;
    const band = stockBand(quantity);
    if (band === "out") totals.outOfStock += 1;
    else if (band === "low") totals.lowStock += 1;
    else totals.inStock += 1;
    return totals;
  }, {
    productCount: 0,
    totalUnits: 0,
    inventoryValue: 0,
    lowStock: 0,
    outOfStock: 0,
    inStock: 0,
  });
}

export function movementDelta(movement) {
  if (movement.type === "sale" || movement.type === "stock_out") return -Number(movement.quantity);
  if (movement.type === "restock" || movement.type === "return" || movement.type === "stock_in") return Number(movement.quantity);
  return movement.direction === "out" ? -Number(movement.quantity) : Number(movement.quantity);
}

export function movementLabel(type) {
  const labels = { restock: "Restock", sale: "Sale", adjustment: "Adjustment", return: "Return", stock_in: "Stock in", stock_out: "Stock out" };
  return labels[type] || type;
}

export function roleLabel(role) {
  return role === "admin" ? "Admin" : "Employee";
}
