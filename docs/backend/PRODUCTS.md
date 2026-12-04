# Product API

The server manages the product catalogue through this API. The React inventory screen reads and writes products here. `baore-items` is no longer a data source.

## Access

Every route uses `requireAuth(env)`. A request without a valid session returns `401` with `Authentication required.`

| Action | Roles |
|---|---|
| List and retrieve | `admin` and `user` (Employee) |
| Create, edit, archive, restore | `admin` only. A `user` receives `403` with `You do not have access to this action.` |

Roles are read from MongoDB on each request.

## Endpoints

All responses are JSON. Errors use `{ "error": "..." }`.

| Method and path | Body or query | Success |
|---|---|---|
| `GET /api/products` | Optional `search`, `category`, `stockStatus`, `expiry`, `archived`, `page`, `pageSize` | `200` `{ "products": [product, ...], "pagination": { ... } }`, newest first |
| `GET /api/products/summary` | None | `200` `{ "summary": { ... } }` with active-catalogue totals and dashboard data |
| `GET /api/products/:id` | None | `200` `{ "product": product }` |
| `POST /api/products` | Product fields as JSON, or multipart fields `product` (JSON string) and optional `image` file | `201` `{ "product": product }` |
| `PATCH /api/products/:id` | One or more of `name`, `category`, `sku`, `shade`, `price`, `reorderPoint`, optional `brand`; or multipart fields `product` (JSON string) and optional replacement `image` file | `200` `{ "product": product }` |
| `POST /api/products/:id/archive` | None | `200` `{ "product": product }` |
| `POST /api/products/:id/restore` | None | `200` `{ "product": product }` |
| `DELETE /api/products/:id` | None; compatibility alias for archive | `200` `{ "message": "Product archived.", "product": product }` |

A product object has exactly these fields:

```json
{
  "id": "…",
  "name": "Velvet Matte Lipstick",
  "category": "Lips",
  "sku": "LIP-001",
  "brand": "Ba'Oré",
  "shade": "Rosewood",
  "imageUrl": null,
  "quantity": 28,
  "reorderPoint": 5,
  "batches": [
    { "batchCode": "LIP-001-OPEN-01", "expiryDate": "2027-10-31", "quantity": 12 }
  ],
  "isArchived": false,
  "archivedAt": null,
  "price": 399,
  "stockStatus": "in_stock",
  "createdAt": "2026-11-21T00:00:00.000Z",
  "updatedAt": "2026-11-21T00:00:00.000Z"
}
```

`imageUrl` is null when no uploaded image is set. Otherwise it is a server-generated `/uploads/products/...` path served by the API server.

`reorderPoint` is per SKU and defaults to 5 for new products and existing records without the field. `stockStatus` is derived and not stored: `out_of_stock` at 0, `low_stock` for positive quantities at or below `reorderPoint`, and `in_stock` above it. A reorder point of 0 disables the low-stock band.

`batches` lists current tracked stock by lot. The starter demo catalogue and new product opening quantities include batch and expiry data; older legacy stock and quantity adjustments that do not identify a shipment may remain untracked. The product's untracked quantity is its total quantity minus the tracked batch quantities. Later batch stock changes go through `POST /api/movements`.

Lists return active products by default. `?archived=true` returns archived products and is Admin-only. Archived records preserve their quantity and batch data, disappear from active inventory and dashboard totals, and cannot be edited or receive stock movements until restored.

Two products may share a `name`; only `sku` is unique (Decision D15). One record is one shade, so a lipstick sold in three shades is three records with the same name and three different SKUs. The inventory screen treats records with a matching name as one shade family and lists their stock together, ordered emptiest first.

`search` matches name, SKU, category, or shade, case-insensitively, as plain text. `family` matches an exact product name case-insensitively and is used by the shade-family detail view. `category` must be one of the six categories. `stockStatus` may be `in_stock`, `low_stock`, or `out_of_stock`. `expiry` may be `expired` (a batch with stock is past its expiry date), `expiring_soon` (a batch with stock expires today or within 30 days), or `attention` (either); dates compare at UTC midnight and empty batches are ignored. `page` is a positive integer; and `pageSize` is `25`, `50`, or `100` (default `25`). Pages beyond the current result range are clamped to the last page. `pagination` contains `page`, `pageSize`, `totalItems`, and `totalPages` (zero when there are no results). Any other query parameter returns `400` with `Invalid request.`

`GET /api/products/summary` provides store-wide counts, inventory value, the latest five active products, up to four restock alerts, and next-SKU suggestions. Archived products are excluded from dashboard totals and alerts; their SKUs are still considered when generating suggestions because SKU uniqueness includes archived products.

## Validation

Bodies are strict Zod schemas. Unknown fields, malformed JSON, and non-object bodies return `400` with `Invalid request.` Other failures return `400` with the first field message.

| Field | Rule |
|---|---|
| `name` | Required on create. Trimmed; at least 3 letters; max 120 characters. Punctuation-only values such as `.` are rejected. |
| `category` | Face, Eyes, Lips, Cheeks, Tools & Brushes, or Skincare. |
| `sku` | Required on create. Exact `PREFIX-###` with an uppercase prefix that matches the category: Face→`FAC`, Lips→`LIP`, Cheeks→`CHK`, Eyes→`EYE`, Tools & Brushes→`TAB`, Skincare→`SKN`. Not auto-corrected. Unique. |
| `brand` | Optional on the wire; always stored as `Ba'Oré`. Any other value is rejected. |
| `shade` | Required. Trimmed; at least 3 letters; max 80 characters. |
| `quantity` | Create only. A JSON whole number from **0 to 99,999**. Defaults to 0. If greater than 0, `batchCode` and `expiryDate` are required and the opening stock is tracked as that batch. |
| `batchCode` | Optional on create only when opening quantity is 0; required with a positive opening quantity. Must be that product's SKU, then `OPEN`, then a two-digit number, such as `LIP-001-OPEN-01`. |
| `expiryDate` | Optional on create only when opening quantity is 0; required with a positive opening quantity. Valid calendar date from **2025-01-01 to 2050-12-31**. |
| `reorderPoint` | Optional on create; editable on update. A JSON whole number from **0 to 99,999**. Defaults to 5. Strings, decimals, negatives, and values above the ceiling are rejected. |
| `price` | Required on create. A JSON number in pesos from **0 to 10,000.00**, with at most two decimal places (Decision D9). |
| `image` | Optional on create or edit. JPEG, PNG, or WebP only; maximum 3 MB. The backend verifies the image signature and assigns a random filename. On edit, omitting the file keeps the current image; a replacement removes the prior stored image after the product is updated. |

The numeric and text checks reuse shared helpers in `server/src/validation/fieldRules.js` and `server/src/models/validators.js`, which the Mongoose schema also uses.

An `:id` that is not a 24-character hex ObjectId returns `400` with `Invalid product id.` An unknown id returns `404` with `Product not found.` A SKU already used by another product returns `409` with `That SKU is already in use.` The unique `sku_1` index backs that check, and a duplicate-key error maps to the same response.

## Quantity is not editable

`PATCH /api/products/:id` rejects any body that contains `quantity`, even alongside valid fields, with `400` and `Quantity cannot be edited here. Record a stock movement to change it.` The products service also rejects `quantity` so callers cannot bypass the controller. Nothing is written. Stock changes go through stock movements only (Decision D4).

## Creation and opening stock

`POST /api/products` runs in one MongoDB transaction (`runTransaction` in `server/src/services/transaction.js`):

1. Check the SKU is free.
2. Insert the product.
3. If `quantity` is greater than 0, store it in the supplied batch and insert a `restock` movement with note `Opening stock`, the batch allocation, `quantityBefore` 0, `quantityAfter` equal to the quantity, `productName` and `sku` snapshots, and `userId` of the admin (Decision D12).
4. Commit.

Any failure aborts the transaction, so a product is never left without its opening movement. A quantity of 0 inserts no movement. A transient transaction error reruns the whole transaction up to 5 times, then returns `503`. There is no non-transactional fallback.

When an image is supplied, the browser sends product data and the file as `multipart/form-data`. The server validates and stores the file in `server/uploads/products/`, then saves only its generated relative path on the product document. The upload is limited to JPEG, PNG, and WebP files up to 3 MB; the backend checks the file signature as well as the claimed MIME type. Uploaded files are ignored by Git. Local deployments must keep this folder persistent and include it in backups; ephemeral hosting should use persistent/object storage instead.

## Edit, archive, and restore

An edit is a single-document `$set` of the validated fields. It changes `updatedAt` and never touches `quantity`. Existing movement snapshots are not rewritten when the name or SKU changes.

Archiving sets `archivedAt`; it does not delete the product or its movement records. The product disappears from the active catalogue and dashboard totals, and stock changes and edits are blocked while archived. Admins can restore it from the Archived view, which clears `archivedAt` and brings its unchanged quantity and batches back to active inventory. The legacy `DELETE /api/products/:id` route is retained as a soft-archive alias; no API route permanently deletes products.

## Limitations

- The inventory screen loads one page at a time; the CSV export contains the currently displayed page.
- Dashboard summary data is fetched separately from the paged inventory results.
- Prices are stored as peso numbers, so binary floating point applies. Two-decimal validation limits the effect.
- Stock changes after creation go through the movement API in `MOVEMENTS.md`.
