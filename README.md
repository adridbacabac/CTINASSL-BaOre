# Ba'Oré Cosmetics Inventory

## Team

- Bacabac, Adrid T.
- Oredina, Reyah Shane V.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, Lucide icons |
| Backend | Node.js, Express, Zod validation |
| Database | MongoDB (replica set `rs0`) with Mongoose |
| Auth | JWT in an httpOnly cookie (`baore_token`) |

## Features

- Sign in with store username and password
- Admin and Employee roles (stored role `user` is labeled Employee in the UI)
- Dashboard metrics, low-stock alerts, and inventory value (Admin)
- Searchable product catalogue with category and stock-status filters, paged at 25 / 50 / 100 rows
- Searchable, paginated activity history; CSV export of the currently displayed inventory page
- Searchable **activity log**: per-product stock history with date, movement type, delta, before → after, and note
- Product create and edit (Admin); reversible archive and restore preserve stock and history
- Per-SKU reorder points drive low-stock status and alerts (default: 5 units)
- Shade families: one record per shade/SKU, so every shade gets its own card; clicking a card opens a details panel listing every shade of that product with its own stock, and **Add shade** prefills the family name, category, price, and next free SKU (Admin)
- Sold-out shelf: out-of-stock products stay visible below the grid, dimmed but still actionable, so a restock is never one click further away
- Restock list on the dashboard counts sold-out and low-stock shades together, emptiest first
- Stock in / stock out and Admin movement types (restock, sale, adjustment, return)
- Batch / lot codes use the product SKU, then OPEN, then two digits (`LIP-001-OPEN-01`). Sales and adjustments name the batch; legacy stock with no batch stays untracked. Expiry dates run from 2025 to 2050 |
- Activity history with product name and SKU snapshots, searchable by product, SKU, type, or note
- Team account management (Admin): create, edit, reset password, delete
- Audit log (Admin): append-only records for product and account actions
- Stock bands: Out of stock (`0`), Low stock (at or below that SKU's reorder point), In stock (above it)
- Inventory limits: quantity and per-SKU reorder point **0–99,999**, price **₱0–₱10,000.00**, SKU `PREFIX-123` matched to category, brand locked to Ba'Oré, movement note ≤ **500** characters

## Project layout

```text
├── vite.config.js       Dev server binding and React plugin
├── src/                 React frontend
│   ├── components/      Pages, layout, auth, modals
│   ├── lib/             API client, validation, helpers (+ *.test.js)
│   ├── state/           App state and session
│   └── styles.css       Brand UI styles
├── server/              Express API
│   ├── src/
│   │   ├── routes/      HTTP paths and middleware
│   │   ├── controllers/ Request handlers
│   │   ├── services/    Business logic and transactions
│   │   ├── models/      Mongoose schemas and stored-field rules
│   │   ├── config/      Environment, database, indexes
│   │   ├── middleware/  Session and role guards
│   │   ├── seed/        Starter catalogue and accounts
│   │   └── migrations/  One-time legacy sample repair
│   └── test/            API tests (need a running MongoDB rs0)
├── docs/                Decisions and API notes
└── SETUP.md             Full local setup guide
```

## Quick start

Full Windows setup (MongoDB replica set, env files, seed, troubleshooting) is in **[SETUP.md](SETUP.md)**.

```powershell
# Install
npm ci
Set-Location server; npm ci; Set-Location ..

# Configure (do not commit these files)
Copy-Item .env.example .env
Copy-Item server\.env.example server\.env
# Edit JWT_SECRET and SEED_* passwords in server\.env

# Seed once (MongoDB rs0 must be PRIMARY)
Set-Location server; npm run seed; Set-Location ..

# Run API (terminal 1)
Set-Location server; npm run dev

# Run frontend (terminal 2, repo root)
npm run dev
```

Open `http://127.0.0.1:5173`. Use the seeded usernames `admin` and `employee` with the passwords you set in `server\.env`.

API health check: `http://127.0.0.1:5000/api/health`

## Scripts

| Location | Command | Purpose |
|---|---|---|
| Root | `npm run dev` | Vite frontend |
| Root | `npm run build` | Production frontend build |
| Root | `npm test` | Frontend unit tests |
| `server/` | `npm run dev` | Express API with watch |
| `server/` | `npm run seed` | Indexes + starter data |
| `server/` | `npm test` | Backend API tests (test database only; needs MongoDB `rs0`) |

## Documentation

| File | Contents |
|---|---|
| [SETUP.md](SETUP.md) | Local install, MongoDB `rs0`, env, seed, run |
| [docs/PROJECT_PRESENTATION_GUIDE.md](docs/PROJECT_PRESENTATION_GUIDE.md) | Project architecture, CRUD map, database, connectivity, security, testing, and presentation Q&A |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md) | ERD, collections, cardinality, and index reference |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Product and architecture decisions |
| [docs/backend/AUTH.md](docs/backend/AUTH.md) | Auth API |
| [docs/backend/PRODUCTS.md](docs/backend/PRODUCTS.md) | Products API |
| [docs/backend/MOVEMENTS.md](docs/backend/MOVEMENTS.md) | Stock movements API |
| [docs/backend/ACCOUNTS.md](docs/backend/ACCOUNTS.md) | Accounts API |
| [docs/backend/LEGACY_MIGRATION.md](docs/backend/LEGACY_MIGRATION.md) | One-time legacy sample repair |

## Notes

- Development is localhost-only. Do not commit `.env` files or real passwords.
- Use `127.0.0.1` consistently for the browser and `CLIENT_ORIGIN` so the session cookie works.
- Quantity on a product is not edited directly after create; record a stock movement instead.
