export const categories = ["Face", "Eyes", "Lips", "Cheeks", "Tools & Brushes", "Skincare"];
export const PRODUCT_BRAND = "Ba'Oré";
export const DEFAULT_REORDER_POINT = 5;
export const DEFAULT_PAGE_SIZE = 25;
export const PAGE_SIZES = [25, 50, 100];
export const MIN_EXPIRY_YEAR = 2025;
export const MAX_EXPIRY_YEAR = 2050;
export const MIN_EXPIRY_DATE = `${MIN_EXPIRY_YEAR}-01-01`;
export const MAX_EXPIRY_DATE = `${MAX_EXPIRY_YEAR}-12-31`;
/** Keep in sync with EXPIRY_WARNING_DAYS in server/src/models/constants.js */
export const EXPIRY_WARNING_DAYS = 30;
export const emptyProduct = {
  name: "",
  category: "Face",
  sku: "",
  quantity: "",
  reorderPoint: String(DEFAULT_REORDER_POINT),
  price: "",
  batchCode: "",
  expiryDate: "",
  brand: PRODUCT_BRAND,
  shade: "",
  imageFile: null,
};
export const emptyAccount = { name: "", email: "", username: "", password: "", role: "user" };

/** Keep in sync with server/src/models/constants.js */
export const MAX_PRODUCT_QUANTITY = 99_999;
export const MAX_PRODUCT_PRICE = 10_000;
export const MAX_PRODUCT_IMAGE_BYTES = 3 * 1024 * 1024;
export const PRODUCT_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_MOVEMENT_QUANTITY = 99_999;
export const MAX_MOVEMENT_NOTE = 500;
export const PRODUCT_NAME_MAX = 120;
export const SKU_LIMIT = 7;
export const SHADE_MAX = 80;
export const ACCOUNT_NAME_MAX = 100;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;
export const PASSWORD_SPECIAL_CHARS = "!@#$%^&*_-";
export const SKU_PREFIX_BY_CATEGORY = Object.freeze({
  Face: "FAC",
  Lips: "LIP",
  Cheeks: "CHK",
  Eyes: "EYE",
  "Tools & Brushes": "TAB",
  Skincare: "SKN",
});
export const SKU_PATTERN = /^(FAC|LIP|CHK|EYE|TAB|SKN)-\d{3}$/;
/** Keep in sync with BATCH_CODE_PATTERN in server/src/models/constants.js */
export const BATCH_CODE_PATTERN = /^(FAC|LIP|CHK|EYE|TAB|SKN)-\d{3}-OPEN-\d{2}$/;

export const employeeMovementTypes = [
  { id: "stock_out", label: "Stock out" },
  { id: "stock_in", label: "Stock in" },
];

export const adminMovementTypes = [
  { id: "restock", label: "Restock" },
  { id: "sale", label: "Sale" },
  { id: "adjustment", label: "Adjustment" },
  { id: "return", label: "Return" },
];
