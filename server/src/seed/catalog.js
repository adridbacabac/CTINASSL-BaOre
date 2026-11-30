export const starterProducts = [
  { name: "Velvet Matte Lipstick", category: "Lips", sku: "LIP-001", brand: "Ba'Oré", shade: "Rosewood", quantity: 28, price: 399, batches: [{ batchCode: "LIP-001-OPEN-01", expiryDate: "2028-11-30", quantity: 28 }] },
  { name: "Dewy Glow Foundation", category: "Face", sku: "FAC-002", brand: "Ba'Oré", shade: "Warm Beige", quantity: 16, price: 699, batches: [{ batchCode: "FAC-002-OPEN-01", expiryDate: "2028-06-30", quantity: 16 }] },
  { name: "Cloud Nine Blush", category: "Cheeks", sku: "CHK-003", brand: "Ba'Oré", shade: "Soft Peach", quantity: 4, price: 349, batches: [{ batchCode: "CHK-003-OPEN-01", expiryDate: "2027-12-31", quantity: 4 }] },
  { name: "Lash Muse Mascara", category: "Eyes", sku: "EYE-004", brand: "Ba'Oré", shade: "Jet Black", quantity: 22, price: 429, batches: [{ batchCode: "EYE-004-OPEN-01", expiryDate: "2028-12-31", quantity: 22 }] },
  { name: "Silk Touch Setting Powder", category: "Face", sku: "FAC-005", brand: "Ba'Oré", shade: "Translucent", quantity: 3, price: 499, batches: [{ batchCode: "FAC-005-OPEN-01", expiryDate: "2027-10-31", quantity: 3 }] },
  { name: "Petal Shine Lip Gloss", category: "Lips", sku: "LIP-006", brand: "Ba'Oré", shade: "Pink Quartz", quantity: 35, price: 299, batches: [{ batchCode: "LIP-006-OPEN-01", expiryDate: "2029-03-31", quantity: 35 }] },
  { name: "Starlit Eyeshadow Palette", category: "Eyes", sku: "EYE-007", brand: "Ba'Oré", shade: "Moonlight", quantity: 12, price: 899, batches: [{ batchCode: "EYE-007-OPEN-01", expiryDate: "2028-09-30", quantity: 12 }] },
  { name: "Sculpt & Define Contour", category: "Cheeks", sku: "CHK-008", brand: "Ba'Oré", shade: "Toffee", quantity: 7, price: 549, batches: [{ batchCode: "CHK-008-OPEN-01", expiryDate: "2028-12-31", quantity: 7 }] },
];

export const starterDemoMovements = [
  {
    sku: "LIP-001", type: "sale", quantity: 2, quantityBefore: 28, quantityAfter: 26,
    userRole: "admin", note: "In-store customer purchase", createdAt: "2026-11-18T10:15:00.000Z",
    batchAllocations: [{ batchCode: "LIP-001-OPEN-01", expiryDate: "2028-11-30", quantity: 2 }],
  },
  {
    sku: "LIP-001", type: "restock", quantity: 2, quantityBefore: 26, quantityAfter: 28,
    userRole: "admin", note: "Supplier replenishment", createdAt: "2026-11-19T08:30:00.000Z",
    batchCode: "LIP-001-OPEN-01", expiryDate: "2028-11-30",
    batchAllocations: [{ batchCode: "LIP-001-OPEN-01", expiryDate: "2028-11-30", quantity: 2 }],
  },
  {
    sku: "FAC-002", type: "stock_in", quantity: 1, quantityBefore: 16, quantityAfter: 17,
    userRole: "user", note: "Received supplier delivery", createdAt: "2026-11-20T09:00:00.000Z",
    batchCode: "FAC-002-DELIVERY-01", expiryDate: "2027-12-31",
    batchAllocations: [{ batchCode: "FAC-002-DELIVERY-01", expiryDate: "2027-12-31", quantity: 1 }],
  },
  {
    sku: "FAC-002", type: "stock_out", quantity: 1, quantityBefore: 17, quantityAfter: 16,
    userRole: "user", note: "Issued to sales floor", createdAt: "2026-11-20T11:00:00.000Z",
    batchAllocations: [{ batchCode: "FAC-002-DELIVERY-01", expiryDate: "2027-12-31", quantity: 1 }],
  },
  {
    sku: "CHK-003", type: "return", quantity: 1, quantityBefore: 4, quantityAfter: 5,
    userRole: "admin", note: "Customer return - sealed item", createdAt: "2026-11-22T13:20:00.000Z",
    batchCode: "CHK-003-RETURN-01", expiryDate: "2027-06-30",
    batchAllocations: [{ batchCode: "CHK-003-RETURN-01", expiryDate: "2027-06-30", quantity: 1 }],
  },
  {
    sku: "CHK-003", type: "sale", quantity: 1, quantityBefore: 5, quantityAfter: 4,
    userRole: "admin", note: "In-store customer purchase", createdAt: "2026-11-23T09:10:00.000Z",
    batchAllocations: [{ batchCode: "CHK-003-RETURN-01", expiryDate: "2027-06-30", quantity: 1 }],
  },
  {
    sku: "FAC-005", type: "adjustment", direction: "out", quantity: 1, quantityBefore: 3, quantityAfter: 2,
    userRole: "admin", note: "Cycle-count correction", createdAt: "2026-11-24T16:00:00.000Z",
    batchAllocations: [{ batchCode: "FAC-005-OPEN-01", expiryDate: "2027-10-31", quantity: 1 }],
  },
  {
    sku: "FAC-005", type: "restock", quantity: 1, quantityBefore: 2, quantityAfter: 3,
    userRole: "admin", note: "Count verified; stock restored", createdAt: "2026-11-25T08:45:00.000Z",
    batchCode: "FAC-005-OPEN-01", expiryDate: "2027-10-31",
    batchAllocations: [{ batchCode: "FAC-005-OPEN-01", expiryDate: "2027-10-31", quantity: 1 }],
  },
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
