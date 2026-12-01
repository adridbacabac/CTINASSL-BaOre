import {
  MAX_PRODUCT_PRICE,
  PRODUCT_BRAND,
  PRODUCT_NAME_MAX,
  SHADE_MAX,
  SKU_PREFIX_BY_CATEGORY,
  BATCH_CODE_PATTERN,
  SKU_PATTERN,
  PASSWORD_SPECIAL_CHARS,
  PASSWORD_SPECIAL_PATTERN,
  ACCOUNT_NAME_MAX,
  USERNAME_MAX,
  USERNAME_MIN,
  USERNAME_PATTERN,
} from "../models/constants.js";

export function countLetters(value) {
  return (String(value).match(/[A-Za-z]/g) || []).length;
}

export function hasMinLetters(value, minimum = 3) {
  return countLetters(value) >= minimum;
}

export const PRODUCT_NAME_MESSAGE = `Product name must include at least 3 letters and be ${PRODUCT_NAME_MAX} characters or fewer.`;
export const SHADE_MESSAGE = `Shade / color must include at least 3 letters and be ${SHADE_MAX} characters or fewer.`;
export const SKU_FORMAT_MESSAGE = "SKU must look like FAC-001 (three-letter category prefix, hyphen, three digits).";
export const SKU_CATEGORY_MESSAGE = "SKU prefix must match the selected category (FAC, LIP, CHK, EYE, TAB, or SKN).";
export const BRAND_MESSAGE = `Brand must be ${PRODUCT_BRAND}.`;
export const PRICE_MESSAGE = `Price must be from 0 to ${MAX_PRODUCT_PRICE.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} with at most two decimal places.`;

export const ACCOUNT_NAME_MESSAGE = `Name must include at least 3 letters and be ${ACCOUNT_NAME_MAX} characters or fewer.`;
export const USERNAME_MESSAGE = `Username must be ${USERNAME_MIN}–${USERNAME_MAX} characters, start with a letter, and use only letters, numbers, and underscores.`;
export const PASSWORD_RULES_MESSAGE = `Password must be at least 8 characters and include uppercase, lowercase, a number, and one of: ${PASSWORD_SPECIAL_CHARS.split("").join(" ")}`;

export function skuPrefixForCategory(category) {
  return SKU_PREFIX_BY_CATEGORY[category] || null;
}

export function isValidSkuFormat(sku) {
  return typeof sku === "string" && SKU_PATTERN.test(sku);
}

export function skuMatchesCategory(sku, category) {
  const prefix = skuPrefixForCategory(category);
  return Boolean(prefix) && isValidSkuFormat(sku) && sku.startsWith(`${prefix}-`);
}

export function batchCodeExample(sku) {
  return isValidSkuFormat(sku) ? `${sku}-OPEN-01` : "LIP-001-OPEN-01";
}

export function batchCodeFormatMessage(sku) {
  return `Batch / lot code must look like ${batchCodeExample(sku)} (the product SKU, OPEN, then a two-digit number).`;
}

export function isValidBatchCodeFormat(batchCode) {
  return typeof batchCode === "string" && BATCH_CODE_PATTERN.test(batchCode);
}

/** The batch code must be that product's SKU, then OPEN, then two digits. */
export function batchCodeMatchesSku(batchCode, sku) {
  return isValidSkuFormat(sku) && isValidBatchCodeFormat(batchCode) && batchCode.startsWith(`${sku}-OPEN-`);
}

export function isLockedBrand(value) {
  return value === PRODUCT_BRAND;
}

export function passwordProblem(password) {
  if (typeof password !== "string" || password.length < 8) {
    return "Password must be at least 8 characters.";
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    return "Password must be 72 bytes or fewer.";
  }
  if (!/[A-Z]/.test(password)) return "Password must include at least one uppercase letter.";
  if (!/[a-z]/.test(password)) return "Password must include at least one lowercase letter.";
  if (!/[0-9]/.test(password)) return "Password must include at least one number.";
  if (!PASSWORD_SPECIAL_PATTERN.test(password)) {
    return `Password must include at least one special character (${PASSWORD_SPECIAL_CHARS.split("").join(" ")}).`;
  }
  return "";
}

export function isStrongPassword(password) {
  return passwordProblem(password) === "";
}
