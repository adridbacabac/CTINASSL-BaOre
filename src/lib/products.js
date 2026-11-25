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
} from "./validation.js";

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

export function validateProductForm(form, mode) {
  const errors = validateProductFields(form, mode);
  return Object.values(errors)[0] || "";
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

export function validateMovementForm(form, allowedTypes) {
  const errors = validateMovementFields(form, allowedTypes);
  return Object.values(errors)[0] || "";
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
