export const CATEGORIES = ["Face", "Eyes", "Lips", "Cheeks", "Tools & Brushes", "Skincare"];

export const MOVEMENT_TYPES = ["restock", "sale", "adjustment", "return", "stock_in", "stock_out"];

export const ADJUSTMENT_DIRECTIONS = ["in", "out"];

export const ROLES = ["admin", "user"];

export const DEFAULT_REORDER_POINT = 5;
export const MIN_EXPIRY_YEAR = 2025;
export const MAX_EXPIRY_YEAR = 2050;
export const MAX_BATCH_CODE_LENGTH = 80;

/** A batch with stock is "expiring soon" when its expiry date is this many days away or fewer. */
export const EXPIRY_WARNING_DAYS = 30;
export const EXPIRY_FILTERS = ["expired", "expiring_soon", "attention"];

export const ADMIN_GUARD_ID = "admin-membership";

/** Locked store brand for every product. */
export const PRODUCT_BRAND = "Ba'Oré";

/** Category → required SKU prefix (PREFIX-###). */
export const SKU_PREFIX_BY_CATEGORY = Object.freeze({
  Face: "FAC",
  Lips: "LIP",
  Cheeks: "CHK",
  Eyes: "EYE",
  "Tools & Brushes": "TAB",
  Skincare: "SKN",
});

export const SKU_PATTERN = /^(FAC|LIP|CHK|EYE|TAB|SKN)-\d{3}$/;

/** Product SKU, then OPEN, then a two-digit batch number: LIP-001-OPEN-01. */
export const BATCH_CODE_PATTERN = /^(FAC|LIP|CHK|EYE|TAB|SKN)-\d{3}-OPEN-\d{2}$/;

export const PRODUCT_NAME_MAX = 120;
export const SHADE_MAX = 80;
export const ACCOUNT_NAME_MAX = 100;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;

/** Accepted special characters for new passwords. */
export const PASSWORD_SPECIAL_CHARS = "!@#$%^&*_-";
export const PASSWORD_SPECIAL_PATTERN = /[!@#$%^&*_-]/;

/** On-hand and opening quantity ceiling for a small cosmetics store. */
export const MAX_PRODUCT_QUANTITY = 99_999;

/** Highest single-unit selling price in pesos (two decimals allowed). */
export const MAX_PRODUCT_PRICE = 10_000;

/** Largest quantity allowed in one stock movement. */
export const MAX_MOVEMENT_QUANTITY = 99_999;

/** Maximum length for an optional movement note. */
export const MAX_MOVEMENT_NOTE = 500;

/** Note stored on the movement that records a product's starting stock (Decision D12). */
export const OPENING_STOCK_NOTE = "Opening stock";
