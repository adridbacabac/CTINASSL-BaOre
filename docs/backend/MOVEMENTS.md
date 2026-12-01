# Stock Movement API

Stock changes go through this API. Creating or editing a product cannot set quantity except for the opening quantity on create, which writes its own `Opening stock` movement. The React app records stock changes through these routes. `baore-movements` is no longer a data source.

## Access

Every route uses `requireAuth(env)`. A missing or invalid session returns `401` with `Authentication required.`

| Method and path | Who |
|---|---|
| `GET /api/movements` | Admin. An Employee receives `403` with `You do not have access to this action.` |
| `GET /api/movements/mine` | Admin and Employee. Returns movements recorded by the caller. |
| `POST /api/movements` | Admin and Employee, for the types allowed to that role. |

The role is the database role loaded for the request.

## Endpoints

Errors use `{ "error": "..." }`. List endpoints return a page of movements and pagination metadata.

| Method and path | Body | Success |
|---|---|---|
| `GET /api/movements` | Optional query `search`, `page`, `pageSize` | `200` `{ "movements": [movement, ...], "pagination": { ... } }`, newest first |
| `GET /api/movements/mine` | Optional query `search`, `page`, `pageSize` | `200` `{ "movements": [movement, ...], "pagination": { ... } }`, newest first |
| `POST /api/movements` | `productId`, `type`, `quantity`, optional `note`, `batchCode` (plus `expiryDate` for stock-in types), and `direction` for an adjustment | `201` `{ "movement": movement }` |

A movement looks like:

```json
{
  "id": "…",
  "productId": "…",
  "productName": "Velvet Matte Lipstick",
  "sku": "LIP-001",
  "userId": "…",
  "type": "sale",
  "quantity": 2,
  "note": "Counter sale",
  "quantityBefore": 10,
  "quantityAfter": 8,
  "batchAllocations": [
    { "batchCode": "LIP-001-OPEN-01", "expiryDate": "2027-10-31", "quantity": 2 }
  ],
  "createdAt": "2026-11-21T00:00:00.000Z"
}
```

`direction` is present only for an adjustment, and is `in` or `out`. `note` is present only when one was saved. `userId` is the account that recorded the movement. The response does not include a password hash or the product's other fields.

`batchAllocations` snapshots batches affected by the movement. Stock-in records the received batch; a sale, stock-out, or adjustment records the batch the user chose. A null `batchCode` and `expiryDate` allocation means stock was removed from the untracked opening/legacy balance.

`search` matches product name, SKU, movement type, and note as case-insensitive plain text. `page` is a positive integer; `pageSize` is `25`, `50`, or `100` (default `25`). Pages beyond the current result range are clamped to the last page. `pagination` contains `page`, `pageSize`, `totalItems`, and `totalPages` (zero when there are no results).

## Movement types

The quantity effect matches `src/lib/stock.js`. The server keeps its own copy of that rule.

| Type | Who may record it | Effect |
|---|---|---|
| `restock` | Admin | Adds `quantity` |
| `sale` | Admin | Subtracts `quantity` |
| `return` | Admin | Adds `quantity` |
| `adjustment` | Admin | Adds when `direction` is `in`, subtracts when `direction` is `out` |
| `stock_in` | Employee | Adds `quantity` |
| `stock_out` | Employee | Subtracts `quantity` |

An admin sending `stock_in` or `stock_out`, or an Employee sending an admin type, returns `403` with `You do not have access to this action.` The product quantity is not changed. A type outside this list returns `400`.

## Validation

The body is a strict Zod object. Unknown fields, including a client-supplied `quantityAfter`, return `400` with `Invalid request.` Malformed JSON returns the same response.

| Field | Rule |
|---|---|
| `productId` | Required string. A value that is not a 24-character hex id returns `400` with `Invalid product id.` A well-formed id for a missing product returns `404` with `Product not found.` |
| `type` | One of the six types above. |
| `quantity` | A JSON whole number from **1 to 99,999**. Zero, negatives, decimals, and numeric strings are rejected. |
| `direction` | Required for `adjustment`, and must be `in` or `out`. Rejected for every other type. |
| `note` | Optional text. Trimmed. At most **500** characters. An empty note is not stored. |
| `batchCode` | Required for `restock`, `stock_in`, and `return`, where a new code starts a new batch. It must be that product's SKU, then `OPEN`, then a two-digit number, such as `LIP-001-OPEN-01` (`400` otherwise). For `sale`, `stock_out`, and `adjustment` it must name a batch of that product that still has stock (`400` otherwise), and a removal cannot exceed that batch's units (`409`). It may be left out only when removing untracked legacy units, or when adding by adjustment to a product with no batches. |
| `expiryDate` | Required for `restock`, `stock_in`, and `return`; rejected for other types because the chosen batch already has an expiry; valid calendar date from **2025-01-01 to 2050-12-31** in `YYYY-MM-DD` format. Past dates within that range can be recorded for accurate stock history. |

A restock (or other positive delta) that would push on-hand stock above **99,999** returns `400`.

## Transaction

`POST /api/movements` runs in `runTransaction` (`server/src/services/transaction.js`). There is no write outside the transaction.

1. Load the product in the session. Missing means `404`.
2. Reject a type the caller's role cannot use.
3. Compute the delta.
4. For stock-in, merge the incoming quantity into its batch (or create a batch); a repeated batch code with a different expiry is rejected.
5. For a sale, stock-out, or adjustment, look up the named batch (unknown codes are rejected) and remove from or add to only that batch; without a code, only untracked units can be removed. Update the product quantity and batch quantities atomically.
6. If there is not enough stock, abort with `409` `There is not enough stock for that movement.` No movement is inserted.
7. Insert the movement with before/after totals, batch allocations, and product name/SKU snapshots. `userId` is the caller.
8. Commit.

A failed insert aborts the quantity change as well. A transient transaction error reruns the whole transaction up to 5 times, then returns `503`. Two stock-outs of the last units cannot both commit: only one update matches `quantity >= amount`.

The product's `updatedAt` changes with the quantity, per Decision D5.

## History

Movements are not updated when a product is renamed, and they are not deleted when the product is hard-deleted. `productName`, `sku`, `quantityBefore`, and `quantityAfter` stay as they were at recording time. Opening-stock movements — created by the API when a product starts with stock, and by the seed for each starter product — use the same collection and appear in these lists.

## Limitations

- The inventory screen calls this API. It updates the shown quantity from `quantityAfter` and does not write the movement to browser storage.
- Current starter-catalogue opening stock includes tracked batch codes and expiry dates. Older legacy opening stock may remain untracked rather than receiving invented batch data. New product opening stock requires a batch code and expiry date at creation.
- The activity screen requests one page at a time; there is no filter by product.
- `GET` responses do not include the account's name. The client can match `userId` to the account list.
- An archived product's id remains on each movement; product detail still returns the archived record, while active product lists omit it.
