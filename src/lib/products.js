import {
  categories,
  MAX_MOVEMENT_NOTE,
  MAX_MOVEMENT_QUANTITY,
  MAX_PRODUCT_PRICE,
  MAX_PRODUCT_QUANTITY,
  MAX_PRODUCT_IMAGE_BYTES,
  PRODUCT_IMAGE_TYPES,
  MAX_EXPIRY_YEAR,
  MIN_EXPIRY_YEAR,
  DEFAULT_REORDER_POINT,
  EXPIRY_WARNING_DAYS,
  PRODUCT_BRAND,
  PRODUCT_NAME_MAX,
  SHADE_MAX,
} from "./constants.js";
import {
  batchCodeFormatMessage,
  batchCodeMatchesSku,
  hasMinLetters,
  isValidBatchCodeFormat,
  PRICE_MESSAGE,
  PRODUCT_NAME_MESSAGE,
  SHADE_MESSAGE,
  SKU_CATEGORY_MESSAGE,
  SKU_FORMAT_MESSAGE,
  isValidSkuFormat,
  skuMatchesCategory,
  skuPrefixForCategory,
} from "./validation.js";
import { movementDelta, movementLabel, stockStatus } from "./stock.js";

const MOVEMENT_TYPES = ["restock", "sale", "adjustment", "return", "stock_in", "stock_out"];
const BATCHED_IN_TYPES = ["restock", "stock_in", "return"];

function isDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isSupportedExpiryDate(value) {
  if (!isDateOnly(value)) return false;
  const year = Number(value.slice(0, 4));
  return year >= MIN_EXPIRY_YEAR && year <= MAX_EXPIRY_YEAR;
}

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
  const reorderPoint = product.reorderPoint === undefined ? DEFAULT_REORDER_POINT : product.reorderPoint;
  if (!Number.isInteger(reorderPoint) || reorderPoint < 0 || reorderPoint > MAX_PRODUCT_QUANTITY) return null;
  if (typeof product.price !== "number" || !hasAtMostTwoDecimalPlaces(product.price) || product.price > MAX_PRODUCT_PRICE) return null;
  const imageUrl = product.imageUrl === undefined ? null : product.imageUrl;
  if (imageUrl !== null && (typeof imageUrl !== "string" || !/^\/uploads\/products\/[a-f0-9-]+\.(?:jpg|png|webp)$/.test(imageUrl))) return null;
  const batches = product.batches === undefined ? [] : product.batches;
  if (!Array.isArray(batches) || batches.some((batch) => (
    !batch || typeof batch.batchCode !== "string" || !batch.batchCode.trim()
    || !isDateOnly(batch.expiryDate) || !Number.isInteger(batch.quantity) || batch.quantity <= 0
  ))) return null;
  if (batches.reduce((total, batch) => total + batch.quantity, 0) > product.quantity) return null;
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    sku: product.sku,
    brand: typeof product.brand === "string" ? product.brand : "",
    shade: typeof product.shade === "string" ? product.shade : "",
    imageUrl,
    quantity: product.quantity,
    reorderPoint,
    batches: batches.map((batch) => ({
      batchCode: batch.batchCode,
      expiryDate: batch.expiryDate,
      quantity: batch.quantity,
    })),
    isArchived: product.isArchived === true,
    archivedAt: typeof product.archivedAt === "string" ? product.archivedAt : null,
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
  const batchAllocations = movement.batchAllocations === undefined ? [] : movement.batchAllocations;
  if (!Array.isArray(batchAllocations) || batchAllocations.some((allocation) => (
    !allocation || !(allocation.batchCode === null || (typeof allocation.batchCode === "string" && allocation.batchCode.trim()))
    || !(allocation.expiryDate === null || isDateOnly(allocation.expiryDate))
    || !Number.isInteger(allocation.quantity) || allocation.quantity <= 0
  ))) return null;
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
    batchAllocations: batchAllocations.map((allocation) => ({
      batchCode: allocation.batchCode,
      expiryDate: allocation.expiryDate,
      quantity: allocation.quantity,
    })),
  };
  if (movement.direction === "in" || movement.direction === "out") profile.direction = movement.direction;
  if (typeof movement.note === "string" && movement.note) profile.note = movement.note;
  return profile;
}

export function sortProducts(products) {
  return [...products].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || b.id.localeCompare(a.id));
}

/**
 * Filters the activity log by product, SKU, movement type, or note.
 *
 * Movements keep a product-name and SKU snapshot, so a renamed or deleted product
 * can still be found by the name it had when the movement was recorded.
 */
export function filterMovements(movements, query) {
  const needle = String(query ?? "").trim().toLowerCase();
  if (!needle) return movements;
  return movements.filter((movement) => (
    [movement.productName, movement.sku, movement.note, movementLabel(movement.type)]
      .some((field) => String(field ?? "").toLowerCase().includes(needle))
  ));
}

/**
 * Units in batches that have already expired or expire within the warning window.
 * Dates compare at UTC midnight, the same way the server filters them.
 */
export function expiryStatus(batches, now = new Date()) {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const warningEnd = today + EXPIRY_WARNING_DAYS * 86_400_000;
  const status = { expiredUnits: 0, expiringSoonUnits: 0, nextExpiryDate: null };
  for (const batch of batches ?? []) {
    if (!batch?.expiryDate || !(batch.quantity > 0)) continue;
    const expires = Date.parse(`${batch.expiryDate}T00:00:00.000Z`);
    if (Number.isNaN(expires)) continue;
    if (expires < today) status.expiredUnits += batch.quantity;
    else if (expires <= warningEnd) status.expiringSoonUnits += batch.quantity;
    if (!status.nextExpiryDate || batch.expiryDate < status.nextExpiryDate) status.nextExpiryDate = batch.expiryDate;
  }
  return status;
}

const CSV_COLUMNS = ["SKU", "Product", "Category", "Shade", "Brand", "Price (PHP)", "Quantity", "Reorder point", "Stock status"];

function csvCell(value) {
  let text = String(value ?? "");
  // Spreadsheets run cells starting with these characters as formulas.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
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
    product.reorderPoint ?? DEFAULT_REORDER_POINT,
    stockStatus(product.quantity, product.reorderPoint).label,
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
  return products.map((product) => {
    if (product.id !== movement.productId) return product;
    let batches = (product.batches ?? []).map((batch) => ({ ...batch }));
    if (movementDelta(movement) > 0) {
      for (const allocation of movement.batchAllocations ?? []) {
        if (!allocation.batchCode || !allocation.expiryDate) continue;
        const existing = batches.find((batch) => batch.batchCode === allocation.batchCode && batch.expiryDate === allocation.expiryDate);
        if (existing) existing.quantity += allocation.quantity;
        else batches.push({ ...allocation });
      }
    } else if (movementDelta(movement) < 0) {
      for (const allocation of movement.batchAllocations ?? []) {
        if (!allocation.batchCode || !allocation.expiryDate) continue;
        const existing = batches.find((batch) => batch.batchCode === allocation.batchCode && batch.expiryDate === allocation.expiryDate);
        if (existing) existing.quantity = Math.max(0, existing.quantity - allocation.quantity);
      }
    }
    batches = batches.filter((batch) => batch.quantity > 0);
    return { ...product, quantity: movement.quantityAfter, batches };
  });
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
  const reorderPoint = Number(form.reorderPoint);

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

  if (form.imageFile) {
    if (!PRODUCT_IMAGE_TYPES.includes(form.imageFile.type)) {
      errors.imageFile = "Choose a JPEG, PNG, or WebP image.";
    } else if (form.imageFile.size > MAX_PRODUCT_IMAGE_BYTES) {
      errors.imageFile = "Product images must be 3 MB or smaller.";
    }
  }

  if (form.reorderPoint === "" || !Number.isInteger(reorderPoint) || reorderPoint < 0 || reorderPoint > MAX_PRODUCT_QUANTITY) {
    errors.reorderPoint = `Reorder point must be a whole number from 0 to ${MAX_PRODUCT_QUANTITY.toLocaleString("en-US")}.`;
  }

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
    if (Number.isInteger(quantity) && quantity > 0) {
      const batchCode = String(form.batchCode ?? "").trim();
      if (!batchCode) errors.batchCode = "Batch / lot code is required for opening stock.";
      else if (!batchCodeMatchesSku(batchCode, sku)) errors.batchCode = batchCodeFormatMessage(sku);
      if (!isSupportedExpiryDate(form.expiryDate)) {
        errors.expiryDate = `Enter a valid expiry date between ${MIN_EXPIRY_YEAR} and ${MAX_EXPIRY_YEAR}.`;
      }
    }
  }

  return errors;
}

export function createProductPayload(form) {
  const quantity = Number(form.quantity);
  const payload = {
    name: form.name.trim(),
    category: form.category,
    sku: form.sku.trim(),
    brand: PRODUCT_BRAND,
    shade: form.shade.trim(),
    reorderPoint: Number(form.reorderPoint),
    price: Number(form.price),
    quantity,
  };
  if (quantity > 0) {
    payload.batchCode = String(form.batchCode ?? "").trim();
    payload.expiryDate = form.expiryDate;
  }
  if (form.imageFile) payload.imageFile = form.imageFile;
  return payload;
}

export function updateProductPayload(form, product) {
  const changes = {};
  const name = form.name.trim();
  const sku = form.sku.trim();
  const shade = form.shade.trim();
  const price = Number(form.price);
  const reorderPoint = Number(form.reorderPoint);
  if (name !== product.name) changes.name = name;
  if (sku !== product.sku) changes.sku = sku;
  if (form.category !== product.category) changes.category = form.category;
  if (shade !== (product.shade || "")) changes.shade = shade;
  if (reorderPoint !== product.reorderPoint) changes.reorderPoint = reorderPoint;
  if (price !== product.price) changes.price = price;
  if (form.imageFile) changes.imageFile = form.imageFile;
  return Object.keys(changes).length ? changes : null;
}

/** Sales, stock-outs, and adjustments act on a batch already on the shelf. */
export function movementPicksBatch(type) {
  return type === "sale" || type === "stock_out" || type === "adjustment";
}

/** Batches that still hold stock, earliest expiry first, plus legacy units with no batch. */
export function batchChoices(product) {
  const batches = (product?.batches ?? [])
    .filter((batch) => batch.quantity > 0)
    .sort((left, right) => left.expiryDate.localeCompare(right.expiryDate) || left.batchCode.localeCompare(right.batchCode));
  const tracked = batches.reduce((sum, batch) => sum + batch.quantity, 0);
  return { batches, untrackedUnits: Math.max(0, (product?.quantity ?? 0) - tracked) };
}

/** Default batch for a movement type: earliest expiry for picks, blank for new arrivals. */
export function defaultBatchCode(type, product) {
  if (!movementPicksBatch(type)) return "";
  return batchChoices(product).batches[0]?.batchCode ?? "";
}

export function validateMovementFields(form, allowedTypes, product) {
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
  if (BATCHED_IN_TYPES.includes(form.type)) {
    const batchCode = String(form.batchCode ?? "").trim();
    const sku = String(product?.sku ?? "").trim();
    if (!batchCode) errors.batchCode = "Batch / lot code is required for stock-in.";
    else if (sku ? !batchCodeMatchesSku(batchCode, sku) : !isValidBatchCodeFormat(batchCode)) {
      errors.batchCode = batchCodeFormatMessage(sku);
    }
    if (!isSupportedExpiryDate(form.expiryDate)) {
      errors.expiryDate = `Enter a valid expiry date between ${MIN_EXPIRY_YEAR} and ${MAX_EXPIRY_YEAR}.`;
    }
    const existing = batchChoices(product).batches.find((batch) => batch.batchCode === batchCode);
    if (existing && !errors.expiryDate && existing.expiryDate !== form.expiryDate) {
      errors.expiryDate = `Batch ${batchCode} already expires on ${existing.expiryDate}.`;
    }
  }
  if (product && movementPicksBatch(form.type)) {
    const { batches, untrackedUnits } = batchChoices(product);
    const batchCode = String(form.batchCode ?? "");
    const removing = form.type !== "adjustment" || form.direction === "out";
    if (batchCode) {
      const chosen = batches.find((batch) => batch.batchCode === batchCode);
      if (!chosen) errors.batchCode = "Choose a batch / lot that exists for this product.";
      else if (removing && !errors.quantity && quantity > chosen.quantity) {
        errors.quantity = `Batch ${chosen.batchCode} only has ${chosen.quantity} unit(s).`;
      }
    } else if (batches.length > 0 && !(removing && untrackedUnits > 0)) {
      errors.batchCode = removing ? "Choose the batch / lot to remove stock from." : "Choose the batch / lot to add the units to.";
    } else if (removing && !errors.quantity && quantity > untrackedUnits) {
      errors.quantity = `Only ${untrackedUnits} unit(s) are not assigned to a batch.`;
    }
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
  if (BATCHED_IN_TYPES.includes(form.type)) {
    payload.batchCode = form.batchCode.trim();
    payload.expiryDate = form.expiryDate;
  } else if (movementPicksBatch(form.type) && form.batchCode) {
    payload.batchCode = form.batchCode;
  }
  if (form.type === "adjustment") payload.direction = form.direction === "out" ? "out" : "in";
  return payload;
}
