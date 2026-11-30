# Data Model and ERD

MongoDB is the only source of truth for products, movements, and accounts. The frontend keeps a copy in memory while signed in, but never persists catalogue data in browser storage.

## Entity relationship diagram

```mermaid
erDiagram
    USER ||--o{ STOCK_MOVEMENT : records
    PRODUCT ||--o{ STOCK_MOVEMENT : "is referenced by"

    USER {
        ObjectId _id PK
        string name
        string email UK
        string username UK
        string passwordHash
        string role
        int sessionVersion
        datetime createdAt
    }

    PRODUCT {
        ObjectId _id PK
        string name
        string category
        string sku UK
        string brand
        string shade
        int quantity
        decimal price
        datetime createdAt
        datetime updatedAt
    }

    STOCK_MOVEMENT {
        ObjectId _id PK
        ObjectId productId FK
        ObjectId userId FK
        string type
        int quantity
        int quantityBefore
        int quantityAfter
        string direction
        string note
        string productName
        string sku
        datetime createdAt
    }

    ADMIN_GUARD {
        string _id PK
        int revision
    }
```

`ADMIN_GUARD` has no relationship to the other collections. It is a singleton document used only to serialize concurrent account-membership changes.

## Cardinality

| Relationship | Cardinality | Notes |
|---|---|---|
| `USER` → `STOCK_MOVEMENT` | One user to zero or more movements | Every movement records exactly one `userId`. Deleting a user leaves historical movements in place, so `userId` can point at a deleted account. |
| `PRODUCT` → `STOCK_MOVEMENT` | One product to zero or more movements | Every movement records exactly one `productId`. Deleting a product is a hard delete, so `productId` can point at a deleted product. |
| Product family | Many product records to one logical family | There is no family collection. Product records with the same `name` are treated as shades of one product. |
| `ADMIN_GUARD` | Singleton | `_id` is always `admin-membership`. The revision counter is incremented inside every account-membership transaction. |

MongoDB does not enforce foreign keys. `productId` and `userId` are ObjectId references maintained by the API services. The snapshots in `stockMovements` keep history readable when the referenced product or user is gone.

## Collections

### `users`

Defined in `server/src/models/User.js`.

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Primary key |
| `name` | String | Required, trimmed |
| `email` | String | Required, lowercase, unique, contains `@` |
| `username` | String | Required, lowercase, unique |
| `passwordHash` | String | Required, bcrypt hash, excluded from queries by default |
| `role` | String | `admin` or `user`; the UI labels `user` as Employee |
| `sessionVersion` | Number | Nonnegative integer; incremented on logout and password reset |
| `createdAt` | Date | Set automatically |

Indexes: unique `email`, unique `username`.

### `products`

Defined in `server/src/models/Product.js`.

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Primary key |
| `name` | String | Required, trimmed, at least 3 letters, max 120 characters |
| `category` | String | One of the six store categories |
| `sku` | String | Required, unique, matches `PREFIX-###` and the category prefix |
| `brand` | String | Locked to `Ba'Oré` |
| `shade` | String | Required, at least 3 letters, max 80 characters |
| `quantity` | Number | Integer from 0 to 99,999; changed only through stock movements after creation |
| `price` | Number | 0 to 10,000 with at most two decimal places |
| `createdAt` | Date | Set automatically |
| `updatedAt` | Date | Updated automatically, including when a movement changes quantity |
| `stockStatus` | String | Derived virtual: `out_of_stock`, `low_stock`, or `in_stock`; not stored |

Indexes: unique `sku`.

Stock bands come from `LOW_STOCK_THRESHOLD = 5`:

| Quantity | Derived status |
|---|---|
| `0` | `out_of_stock` |
| `1–5` | `low_stock` |
| `>5` | `in_stock` |

One product record is one shade/SKU. A family such as Velvet Matte Lipstick with three shades is three product records sharing the same `name` and using different SKUs.

### `stockMovements`

Defined in `server/src/models/StockMovement.js`.

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Primary key |
| `productId` | ObjectId | References `products`; required |
| `userId` | ObjectId | References `users`; required |
| `type` | String | `restock`, `sale`, `adjustment`, `return`, `stock_in`, or `stock_out` |
| `quantity` | Number | Integer from 1 to 99,999 |
| `quantityBefore` | Number | Nonnegative integer captured before the change |
| `quantityAfter` | Number | Nonnegative integer captured after the change |
| `direction` | String | Required only for `adjustment`; `in` or `out` |
| `note` | String | Optional, trimmed, max 500 characters |
| `productName` | String | Snapshot of the product name at recording time |
| `sku` | String | Snapshot of the product SKU at recording time |
| `createdAt` | Date | Set automatically |

Indexes: `{ createdAt: -1 }`, `{ userId: 1, createdAt: -1 }`, `{ productId: 1, createdAt: -1 }`.

The name, SKU, and before/after quantities are snapshots. Renaming or deleting a product does not rewrite old movements.

### `adminGuards`

Defined in `server/src/models/AdminGuard.js`.

| Field | Type | Rules |
|---|---|---|
| `_id` | String | Always `admin-membership` |
| `revision` | Number | Nonnegative integer incremented as the shared write in membership transactions |

The guard document ensures concurrent account changes conflict on the same document. The service then re-reads the admin count inside the transaction and aborts if no administrator would remain.

## Lifecycle and consistency rules

| Operation | Database effect |
|---|---|
| Create product with opening stock | One transaction inserts the product and a `restock` movement noted `Opening stock` |
| Create product with quantity 0 | Product only; no movement |
| Record a stock movement | One transaction conditionally updates `products.quantity` and inserts the movement; negative quantities are prevented |
| Edit a product | Updates catalogue fields only; `quantity` is rejected by the API |
| Delete a product | Hard-deletes the product; movements and their snapshots remain |
| Delete a user | Deletes the account; historical movements remain and show as `Unknown` in the UI |
| Logout | Increments `sessionVersion` and clears the cookie |
| Password reset | Stores a new bcrypt hash and increments `sessionVersion`, ending existing sessions |

Transactions require MongoDB to run as the single-node replica set `rs0`. There is no non-transactional fallback for stock changes or account-membership changes.

## Indexes

| Collection | Index | Purpose |
|---|---|---|
| `users` | `{ email: 1 }` unique | Prevent duplicate email addresses |
| `users` | `{ username: 1 }` unique | Prevent duplicate usernames |
| `products` | `{ sku: 1 }` unique | Prevent duplicate SKUs and back SKU availability checks |
| `stockMovements` | `{ createdAt: -1 }` | Newest-first activity list |
| `stockMovements` | `{ userId: 1, createdAt: -1 }` | Employee's own movement list |
| `stockMovements` | `{ productId: 1, createdAt: -1 }` | Per-product movement queries |

Indexes are created by `ensureIndexes()` during server startup and during seeding, not automatically when a model is imported.
