export const starterProducts = [
  { name: "Velvet Matte Lipstick", category: "Lips", sku: "LIP-001", brand: "Ba'Oré", shade: "Rosewood", quantity: 28, price: 399 },
  { name: "Dewy Glow Foundation", category: "Face", sku: "FAC-002", brand: "Ba'Oré", shade: "Warm Beige", quantity: 16, price: 699 },
  { name: "Cloud Nine Blush", category: "Cheeks", sku: "CHK-003", brand: "Ba'Oré", shade: "Soft Peach", quantity: 4, price: 349 },
  { name: "Lash Muse Mascara", category: "Eyes", sku: "EYE-004", brand: "Ba'Oré", shade: "Jet Black", quantity: 22, price: 429 },
  { name: "Silk Touch Setting Powder", category: "Face", sku: "FAC-005", brand: "Ba'Oré", shade: "Translucent", quantity: 3, price: 499 },
  { name: "Petal Shine Lip Gloss", category: "Lips", sku: "LIP-006", brand: "Ba'Oré", shade: "Pink Quartz", quantity: 35, price: 299 },
  { name: "Starlit Eyeshadow Palette", category: "Eyes", sku: "EYE-007", brand: "Ba'Oré", shade: "Moonlight", quantity: 12, price: 899 },
  { name: "Sculpt & Define Contour", category: "Cheeks", sku: "CHK-008", brand: "Ba'Oré", shade: "Toffee", quantity: 7, price: 549 },

  // Extra shades for three product families. One record is one shade, so these give
  // the inventory screen real per-shade stock: one sold out, two low, two healthy.
  { name: "Velvet Matte Lipstick", category: "Lips", sku: "LIP-009", brand: "Ba'Oré", shade: "Ruby Kiss", quantity: 2, price: 399 },
  { name: "Velvet Matte Lipstick", category: "Lips", sku: "LIP-010", brand: "Ba'Oré", shade: "Plum Noir", quantity: 18, price: 399 },
  { name: "Dewy Glow Foundation", category: "Face", sku: "FAC-009", brand: "Ba'Oré", shade: "Porcelain Ivory", quantity: 0, price: 699 },
  { name: "Dewy Glow Foundation", category: "Face", sku: "FAC-010", brand: "Ba'Oré", shade: "Golden Honey", quantity: 12, price: 699 },
  { name: "Sculpt & Define Contour", category: "Cheeks", sku: "CHK-009", brand: "Ba'Oré", shade: "Cool Taupe", quantity: 4, price: 549 },
  { name: "Sculpt & Define Contour", category: "Cheeks", sku: "CHK-010", brand: "Ba'Oré", shade: "Warm Bronze", quantity: 20, price: 549 },
];

export const starterAccounts = [
  {
    name: "Admin One",
    email: "admin@baore.com",
    username: "admin",
    role: "admin",
    passwordEnv: "SEED_ADMIN_PASSWORD",
  },
  {
    name: "User One",
    email: "user@baore.com",
    username: "employee",
    role: "user",
    passwordEnv: "SEED_EMPLOYEE_PASSWORD",
  },
];
