import {
  categories,
  MAX_MOVEMENT_NOTE,
  MAX_MOVEMENT_QUANTITY,
  MAX_PRODUCT_PRICE,
  MAX_PRODUCT_QUANTITY,
  PRODUCT_BRAND,
  PRODUCT_NAME_MAX,
  SHADE_MAX,
} from "./constants.js";
import {
  hasMinLetters,
  PRICE_MESSAGE,
  PRODUCT_NAME_MESSAGE,
  SHADE_MESSAGE,
  SKU_CATEGORY_MESSAGE,
  SKU_FORMAT_MESSAGE,
  isValidSkuFormat,
  skuMatchesCategory,
  skuPrefixForCategory,
} from "./validation.js";
import { movementLabel, stockStatus } from "./stock.js";

const MOVEMENT_TYPES = ["restock", "sale", "adjustment", "return", "stock_in", "stock_out"];

function hasAtMostTwoDecimalPlaces(value) {
  if (!Number.isFinite(value) || value < 0) return false;
  const cents = value * 100;
  return Math.abs(cents - Math.round(cents)) < 1e-8;
}

export function normalizeProduct(product) {
  if (!product || typeof product !== "object" || typeof product.id !== "string") return null;
  if (!categories.includes(product.category)) return null;
  if (typeof product.name !== "string" || typeof product.sku !== "string") return null;
  if (!Number.isInteger(product.quantity) || product.quantity < 0 || product.quantity > MAX_PRODUCT_QUANTITY) return null;
  if (typeof product.price !== "number" || !hasAtMostTwoDecimalPlaces(product.price) || product.price > MAX_PRODUCT_PRICE) return null;
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    sku: product.sku,
    brand: typeof product.brand === "string" ? product.brand : "",
    shade: typeof product.shade === "string" ? product.shade : "",
    quantity: product.quantity,
    price: product.price,
    stockStatus: typeof product.stockStatus === "string" ? product.stockStatus : null,
    createdAt: typeof product.createdAt === "string" ? product.createdAt : null,
    updatedAt: typeof product.updatedAt === "string" ? product.updatedAt : null,
  };
}

export function normalizeMovement(movement) {
  if (!movement || typeof movement !== "object") return null;
  if (typeof movement.id !== "string" || typeof movement.productId !== "string" || typeof movement.userId !== "string") return null;
  if (!MOVEMENT_TYPES.includes(movement.type)) return null;
  if (!Number.isInteger(movement.quantity) || movement.quantity <= 0) return null;
  if (!Number.isInteger(movement.quantityBefore) || movement.quantityBefore < 0) return null;
  if (!Number.isInteger(movement.quantityAfter) || movement.quantityAfter < 0) return null;
  const profile = {
    id: movement.id,
    productId: movement.productId,
    productName: typeof movement.productName === "string" ? movement.productName : "",
    sku: typeof movement.sku === "string" ? movement.sku : "",
    userId: movement.userId,
    type: movement.type,
    quantity: movement.quantity,
    quantityBefore: movement.quantityBefore,
    quantityAfter: movement.quantityAfter,
    createdAt: typeof movement.createdAt === "string" ? movement.createdAt : null,
  };
  if (movement.direction === "in" || movement.direction === "out") profile.direction = movement.direction;
  if (typeof movement.note === "string" && movement.note) profile.note = movement.note;
  return profile;
}

export function sortProducts(products) {
  return [...products].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id));
}

export const inventorySortOptions = [
  { id: "newest", label: "Newest first" },
  { id: "name", label: "Name A–Z" },
  { id: "stock_low", label: "Stock: low to high" },
  { id: "stock_high", label: "Stock: high to low" },
  { id: "price_low", label: "Price: low to high" },
  { id: "price_high", label: "Price: high to low" },
];

function compareProductNames(a, b) {
  return String(a.name ?? "").localeCompare(String(b.name ?? "")) || String(a.id).localeCompare(String(b.id));
}

/**
 * Orders the currently filtered shelf. Out-of-stock products still sit below the
 * available grid because the page partitions them after this sort.
 */
export function sortInventory(products, sortId = "newest") {
  const sorted = [...products];
  switch (sortId) {
    case "name":
      return sorted.sort(compareProductNames);
    case "stock_low":
      return sorted.sort((a, b) => Number(a.quantity) - Number(b.quantity) || compareProductNames(a, b));
    case "stock_high":
      return sorted.sort((a, b) => Number(b.quantity) - Number(a.quantity) || compareProductNames(a, b));
    case "price_low":
      return sorted.sort((a, b) => Number(a.price) - Number(b.price) || compareProductNames(a, b));
    case "price_high":
      return sorted.sort((a, b) => Number(b.price) - Number(a.price) || compareProductNames(a, b));
    default:
      return sortProducts(sorted);
  }
}

/**
 * Builds the Activity product picker from the movement snapshots. Using the
 * snapshot keeps renamed or deleted products selectable by the name they had
 * when the movement was recorded.
 */
export function movementProductOptions(movements) {
  const byId = new Map();
  for (const movement of movements) {
    if (!movement?.productId || byId.has(movement.productId)) continue;
    const product = movementProductLabel(movement);
    byId.set(movement.productId, {
      id: movement.productId,
      name: product.name,
      sku: product.sku,
      label: [product.name, product.sku].filter(Boolean).join(" · "),
    });
  }
  return [...byId.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Filters the activity log by product, SKU, movement type, or note.
 *
 * Movements keep a product-name and SKU snapshot, so a renamed or deleted product
 * can still be found by the name it had when the movement was recorded.
 */
export function filterMovements(movements, query, productId = "all") {
  const needle = String(query ?? "").trim().toLowerCase();
  const selectedProduct = productId && productId !== "all" ? productId : null;
  return movements.filter((movement) => {
    if (selectedProduct && movement.productId !== selectedProduct) return false;
    if (!needle) return true;
    return [movement.productName, movement.sku, movement.note, movementLabel(movement.type)]
      .some((field) => String(field ?? "").toLowerCase().includes(needle));
  });
}

const CSV_COLUMNS = ["SKU", "Product", "Category", "Shade", "Brand", "Price (PHP)", "Quantity", "Stock status"];

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The current shelf as spreadsheet rows, so the data is not trapped in the app. */
export function productsToCsv(products) {
  const rows = products.map((product) => [
    product.sku,
    product.name,
    product.category,
    product.shade ?? "",
    product.brand ?? "",
    Number(product.price).toFixed(2),
    product.quantity,
    stockStatus(product.quantity).label,
  ]);
  return [CSV_COLUMNS, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function upsertProduct(products, product) {
  const exists = products.some((item) => item.id === product.id);
  const next = exists
    ? products.map((item) => (item.id === product.id ? product : item))
    : [product, ...products];
  return sortProducts(next);
}

export function removeProduct(products, id) {
  return products.filter((product) => product.id !== id);
}

/**
 * One record is one shade of one product, so "shades of a product" means every
 * record sharing the same product name. Ordered emptiest first, because those are
 * the shades that need restocking.
 */
export function shadesOfProduct(products, product) {
  const key = String(product?.name ?? "").trim().toLowerCase();
  if (!key) return [];
  return products
    .filter((item) => String(item.name ?? "").trim().toLowerCase() === key)
    .sort((a, b) => Number(a.quantity) - Number(b.quantity) || String(a.shade).localeCompare(String(b.shade)));
}

/** Splits the grid so sold-out products can sit below the sellable ones. */
export function partitionByAvailability(products) {
  const available = [];
  const outOfStock = [];
  for (const product of products) {
    if (Number(product.quantity) > 0) available.push(product);
    else outOfStock.push(product);
  }
  return { available, outOfStock };
}

/**
 * Next free SKU for a category, such as FAC-011, so adding a shade of an existing
 * product does not require inventing a unique SKU by hand. Returns "" when the
 * category has already used 999, in which case the caller must type one.
 */
export function nextSkuForCategory(products, category) {
  const prefix = skuPrefixForCategory(category);
  if (!prefix) return "";
  let highest = 0;
  for (const product of products) {
    const match = new RegExp(`^${prefix}-(\\d{3})$`).exec(String(product.sku ?? "").trim().toUpperCase());
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  const next = highest + 1;
  return next <= 999 ? `${prefix}-${String(next).padStart(3, "0")}` : "";
}

export function applyMovement(products, movement) {
  return products.map((product) => (
    product.id === movement.productId ? { ...product, quantity: movement.quantityAfter } : product
  ));
}

export function catalogView(status, products) {
  if (status === "loading" || status === "idle") return "loading";
  if (status === "error") return "error";
  if (!products.length) return "empty";
  return "ready";
}

export function activityView(status, movements) {
  if (status === "loading" || status === "idle") return "loading";
  if (status === "error") return "error";
  if (!movements.length) return "empty";
  return "ready";
}

export function movementProductLabel(movement) {
  const name = typeof movement?.productName === "string" ? movement.productName.trim() : "";
  const sku = typeof movement?.sku === "string" ? movement.sku.trim() : "";
  return { name: name || "Removed product", sku };
}

export function openingStockNeedsRefresh(product) {
  return Number(product?.quantity) > 0;
}

/**
 * Returns a map of field → message. Empty object means the form is valid.
 */
export function validateProductFields(form, mode) {
  const errors = {};
  const name = form.name.trim();
  const sku = form.sku.trim();
  const shade = form.shade.trim();

  if (!name) errors.name = "Product name is required.";
  else if (name.length > PRODUCT_NAME_MAX || !hasMinLetters(name, 3)) errors.name = PRODUCT_NAME_MESSAGE;

  if (!categories.includes(form.category)) errors.category = "Choose one of the store categories.";

  if (!sku) errors.sku = "SKU is required.";
  else if (!isValidSkuFormat(sku)) errors.sku = SKU_FORMAT_MESSAGE;
  else if (categories.includes(form.category) && !skuMatchesCategory(sku, form.category)) {
    errors.sku = SKU_CATEGORY_MESSAGE;
  }

  if (!shade) errors.shade = "Shade / color is required.";
  else if (shade.length > SHADE_MAX || !hasMinLetters(shade, 3)) errors.shade = SHADE_MESSAGE;

  const price = Number(form.price);
  if (form.price === "" || !Number.isFinite(price) || price < 0 || !hasAtMostTwoDecimalPlaces(price) || price > MAX_PRODUCT_PRICE) {
    errors.price = PRICE_MESSAGE;
  }

  if (mode === "create") {
    const quantity = Number(form.quantity);
    if (form.quantity === "" || !Number.isInteger(quantity) || quantity < 0) {
      errors.quantity = "Opening quantity must be a whole number of 0 or more.";
    } else if (quantity > MAX_PRODUCT_QUANTITY) {
      errors.quantity = `Quantity must be at most ${MAX_PRODUCT_QUANTITY.toLocaleString("en-US")}.`;
    }
  }

  return errors;
}

export function createProductPayload(form) {
  return {
    name: form.name.trim(),
    category: form.category,
    sku: form.sku.trim(),
    brand: PRODUCT_BRAND,
    shade: form.shade.trim(),
    price: Number(form.price),
    quantity: Number(form.quantity),
  };
}

export function updateProductPayload(form, product) {
  const changes = {};
  const name = form.name.trim();
  const sku = form.sku.trim();
  const shade = form.shade.trim();
  const price = Number(form.price);
  if (name !== product.name) changes.name = name;
  if (sku !== product.sku) changes.sku = sku;
  if (form.category !== product.category) changes.category = form.category;
  if (shade !== (product.shade || "")) changes.shade = shade;
  if (price !== product.price) changes.price = price;
  return Object.keys(changes).length ? changes : null;
}

export function validateMovementFields(form, allowedTypes) {
  const errors = {};
  if (!allowedTypes.some((type) => type.id === form.type)) {
    errors.type = "You do not have access to this action.";
  }
  const quantity = Number(form.quantity);
  if (!Number.isInteger(quantity) || quantity <= 0) {
    errors.quantity = "Enter a whole number of units of 1 or more.";
  } else if (quantity > MAX_MOVEMENT_QUANTITY) {
    errors.quantity = `Units must be at most ${MAX_MOVEMENT_QUANTITY.toLocaleString("en-US")}.`;
  }
  if (form.type === "adjustment" && form.direction !== "in" && form.direction !== "out") {
    errors.direction = "Direction must be in or out for an adjustment.";
  }
  const note = form.note.trim();
  if (note.length > MAX_MOVEMENT_NOTE) {
    errors.note = `Note must be ${MAX_MOVEMENT_NOTE} characters or fewer.`;
  }
  return errors;
}

export function movementPayload(form, productId) {
  const payload = {
    productId,
    type: form.type,
    quantity: Number(form.quantity),
  };
  const note = form.note.trim();
  if (note) payload.note = note;
  if (form.type === "adjustment") payload.direction = form.direction === "out" ? "out" : "in";
  return payload;
}
