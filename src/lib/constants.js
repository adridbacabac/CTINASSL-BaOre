export const categories = ["Face", "Eyes", "Lips", "Cheeks", "Tools & Brushes", "Skincare"];
export const PRODUCT_BRAND = "Ba'Oré";
export const emptyProduct = {
  name: "",
  category: "Face",
  sku: "",
  quantity: "",
  price: "",
  brand: PRODUCT_BRAND,
  shade: "",
};
export const emptyAccount = { name: "", email: "", username: "", password: "", role: "user" };
export const LOW_STOCK = 5;

/** Keep in sync with server/src/models/constants.js */
export const MAX_PRODUCT_QUANTITY = 99_999;
export const MAX_PRODUCT_PRICE = 10_000;
export const MAX_MOVEMENT_QUANTITY = 99_999;
export const MAX_MOVEMENT_NOTE = 500;
export const PRODUCT_NAME_MAX = 120;
export const NAME_LIMIT = PRODUCT_NAME_MAX;
export const SKU_LIMIT = 7;
export const BRAND_LIMIT = 80;
export const SHADE_MAX = 80;
export const SHADE_LIMIT = SHADE_MAX;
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
