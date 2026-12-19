# Multi-Store Product Intelligence Platform

Connect several Shopify stores, import their full public product catalogs, browse everything in one searchable catalog, and track how prices change over time.

Only public data is used (`/products.json` and `/meta.json`). No API keys, OAuth or user accounts.

**Stack:** NestJS 12 · TypeScript · PostgreSQL · Prisma 7 · React 19 · Vite · Tailwind CSS 4

---

## Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Quick start](#quick-start)
- [Environment variables](#environment-variables)
- [REST API](#rest-api)
- [Architecture](#architecture)
- [Database design](#database-design)
- [Import flow](#import-flow)
- [Price tracking logic](#price-tracking-logic)
- [Error handling](#error-handling)
- [Testing](#testing)
- [Known limitations](#known-limitations)
- [What I would improve with more time](#what-i-would-improve-with-more-time)

---

## Screenshots

> Screenshots are in [`docs/screenshots/`](docs/screenshots/).

| Catalog | Product page |
|---|---|
| ![Catalog](docs/screenshots/catalog.png) | ![Product](docs/screenshots/product.png) |

| Stores | Dashboard |
|---|---|
| ![Stores](docs/screenshots/stores.png) | ![Dashboard](docs/screenshots/dashboard.png) |

---

## Features

**Store management**
- Add a store by URL in any format: `allbirds.com`, `www.allbirds.com` and `https://www.allbirds.com/` all become `allbirds.com`.
- Before saving, the store's `/products.json` is checked, and name, currency and country are read from `/meta.json`.
- Duplicate stores are rejected (`409`).
- Each store shows its status (`pending`, `importing`, `completed`, `failed`), product count, last import time, and a clear error message when something went wrong.
- Start an import manually, or remove a store.

**Product import**
- Fetches `/products.json?limit=250&page=N` until an empty page, so the whole catalog is imported, not just page 1.
- Saves products (title, handle, vendor, type, tags, description, Shopify dates), all images, and all variants (Shopify ID, title, SKU, price, compare-at price, availability, options).
- No duplicates on re-import: upserts on `(storeId, shopifyId)` for products and variants.
- Runs in the background (`202 Accepted`), with a 2s pause between pages; each page is saved in one transaction.
- Every run is logged (`ImportRun`): start and end time, status, pages, products, variants, error.
- Live progress in the UI ("page 3, 750 products").

**Catalog**
- Products from all stores in one view: image, title, store, lowest variant price, availability.
- Case-insensitive title search; filter by one or more stores, price range and availability; sort by price or title (both directions).
- Server-side pagination with the total count.
- Search, filters, sort and page are all kept in the URL, so a view can be reloaded or shared.
- A "Price changed" badge on products whose price changed in the last 7 days.
- Product page with all images, all variants and the price history.

**Price tracking**
- The first import records each variant's starting price.
- Later imports compare each price with the most recent recorded price and add a record **only if it changed**.
- Records keep the old price, the new price and the date. They are never updated or deleted.

**Dashboard**
- Stores, products, variants, products with price changes, last successful import.
- Bonus: the 10 most recent price changes and the stores with failed imports.

---

## Quick start

### Option A: Docker (recommended)

**You need:** Docker Desktop (or Docker Engine with Compose v2).

```bash
docker compose up --build
```

That one command starts 3 containers:

| Container | What it does | Address |
|---|---|---|
| `db` | PostgreSQL 18. Data is kept in a Docker volume. | not published (no clash with a local PostgreSQL) |
| `backend` | Runs `prisma migrate deploy`, then starts the API | http://localhost:3000 |
| `frontend` | The built React app, served by nginx | http://localhost:8080 |

Then open http://localhost:8080 → **Stores** → add `allbirds.com`, `colourpop.com` or `tentree.com` → **Import**.

No `.env` file is needed: every setting has a default. To change ports or the database password, copy the root `.env.example` to `.env` and edit it.

Stop with `docker compose down`. Add `-v` to also delete the database.

### Option B: run locally

**You need:** Node.js 24+ and PostgreSQL 15+ running locally.

```bash
# 1. Backend
cd backend
cp .env.example .env          # set your PostgreSQL password in DATABASE_URL
npm install                   # also generates the Prisma client
npx prisma migrate deploy     # creates the database tables
npm run start:dev             # API on http://localhost:3000

# 2. Frontend (in a second terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                   # app on http://localhost:5173
```

Then open http://localhost:5173 → **Stores** → add `allbirds.com`, `colourpop.com` or `tentree.com` → **Import**.

---

## Environment variables

All configuration comes from environment variables (see `backend/.env.example` and `frontend/.env.example`). With Docker, `docker-compose.yml` sets them, and the root `.env.example` lists the ones you can override (ports, database credentials, Shopify settings).

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | (required) | PostgreSQL connection string |
| `PORT` | `3000` | Backend port |
| `CORS_ORIGIN` | `http://localhost:5173` | Frontend origin(s) allowed to call the API, comma-separated |
| `SHOPIFY_TIMEOUT_MS` | `15000` | Timeout for one request to a store |
| `SHOPIFY_MAX_RETRIES` | `3` | Retries for `429` and `5xx` answers |
| `SHOPIFY_PAGE_DELAY_MS` | `2000` | Pause between two pages of an import |
| `VITE_API_URL` (frontend) | `http://localhost:3000` | Where the frontend finds the API |

---

## REST API

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/stores` | Add a store. Body: `{ "domain": "allbirds.com" }` |
| `GET` | `/stores` | List stores with status, product count, last import |
| `DELETE` | `/stores/:id` | Remove a store and all its data |
| `POST` | `/stores/:id/import` | Start an import (`202`, runs in the background; `409` if one is running) |
| `GET` | `/stores/:id/imports` | Import runs of a store (history and progress) |
| `GET` | `/products` | Catalog page (see below) |
| `GET` | `/products/:id` | One product with images and variants |
| `GET` | `/products/:id/price-history` | Price history of every variant, oldest first |
| `GET` | `/dashboard` | Statistics |
| `GET` | `/health` | App and database check |

**`GET /products` query parameters**

`search`, `storeIds` (`1,2`), `minPrice`, `maxPrice`, `available` (`true`/`false`), `sort` (`price_asc`, `price_desc`, `title_asc`, `title_desc`), `page` (default 1), `limit` (default 24, max 100).

```json
{
  "data": [{ "id": 1, "title": "...", "price": "98.00", "available": true, "image": "...", "store": { "name": "Allbirds", "currency": "USD" }, "recentPriceChange": false }],
  "meta": { "page": 1, "limit": 24, "total": 750, "totalPages": 32 }
}
```

Prices are returned as exact strings with 2 decimals (`"98.00"`), never as floats.

**Errors** always have the same shape and a matching HTTP status:

```json
{ "error": { "code": "STORE_ALREADY_EXISTS", "message": "Store \"allbirds.com\" has already been added." } }
```

Examples: `VALIDATION_ERROR` (400), `INVALID_DOMAIN` (400), `STORE_UNREACHABLE` (400), `INVALID_PRICE_RANGE` (400), `STORE_NOT_FOUND` / `PRODUCT_NOT_FOUND` (404), `STORE_ALREADY_EXISTS` / `IMPORT_ALREADY_RUNNING` (409), `INTERNAL_ERROR` (500, details are logged, never sent).

---

## Architecture

```
React (Vite)  ──HTTP/JSON──►  NestJS API  ──Prisma──►  PostgreSQL
                                   │
                                   └──HTTPS──►  Shopify stores (/products.json, /meta.json)
```

**Backend modules** (`backend/src/`):

| Module | Responsibility |
|---|---|
| `stores` | Add / list / remove stores, domain normalization, verification |
| `import` | Import runs: page loop, normalization, saving, logging |
| `products` | Catalog query (search, filters, sort, pagination), product details |
| `prices` | The price-change rule and the price history endpoint |
| `dashboard` | Statistics |
| `shopify` | The **only** code that talks to Shopify: timeouts, retries, error codes |
| `prisma` | One shared database client (global module) |
| `common` | Global exception filter (the error format) |

**Rules I followed**
- Controllers only handle HTTP (routes, params, status codes). All logic is in services.
- All mapping from raw Shopify data to the internal model is in one file: `import/shopify-normalizer.ts`. The frontend never sees raw Shopify data.
- Input is validated with DTOs (`class-validator`) through a global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`).
- Configuration comes only from environment variables.

**Frontend** (`frontend/src/`): `api/` (one fetch wrapper + types), `lib/useApi.ts` (loading/error/reload), `components/`, `pages/` (Catalog, Product, Stores, Dashboard). The catalog state lives in the URL (`useSearchParams`). Product descriptions are third-party HTML, so they are shown as plain text and never injected into the page.

---

## Database design

```
Store 1 ─── N ImportRun        (one row per import attempt)
Store 1 ─── N Product
Product 1 ─── N ProductImage
Product 1 ─── N Variant
Variant 1 ─── N PriceHistory   (append-only)
```

Full schema: [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma). Design notes: [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md).

**Key decisions**

| Decision | Why |
|---|---|
| `@@unique([storeId, shopifyId])` on `Product` and `Variant` | "Unique within one store". Makes upserts possible, so re-imports never create duplicates. The database enforces it. |
| Shopify IDs stored as `String` | They are larger than `Int` allows, and `BigInt` cannot be serialized by `JSON.stringify`. We never do math with them. |
| Money as `Decimal(10,2)`, never `Float` | Floats are not exact (`0.1 + 0.2 ≠ 0.3`), which could record fake price changes. |
| `minPrice` and `available` stored on `Product` | Calculated once during import, so the catalog can filter and sort on one indexed column instead of aggregating variants on every request. |
| `lastPriceChangeAt` on `Product` | Powers the "price changed" badge and the dashboard count. Set only on real changes. |
| `onDelete: Cascade` from `Store` | Removing a store removes its data. (The import itself never deletes history.) |
| Indexes on `minPrice`, `title`, `available`, `lastPriceChangeAt`, `(variantId, changedAt)` | Match the catalog filters, sorts and the "latest price" lookup. No separate `storeId` index: the unique key already starts with it. |

---

## Import flow

```
POST /stores/:id/import
  ├─ store → IMPORTING (one atomic update; a second click gets 409)
  ├─ create ImportRun (RUNNING), answer 202
  └─ background:
       for page = 1, 2, 3, …
         fetch /products.json?limit=250&page=N   (timeout, retries on 429/5xx)
         empty list?  → stop
         normalize every product (one place)
         skip products already seen in this run (the catalog can shift during an import)
         save the page in ONE transaction:
           • upsert products and variants on (storeId, shopifyId)
           • replace images
           • insert price records where needed
         update ImportRun progress
         wait 2s
       success → ImportRun SUCCESS, store COMPLETED, productsCount updated
       error   → ImportRun FAILED + error, store FAILED + clear message
                 (pages saved before the error are kept and counted)
```

- **One store failing never affects another:** each run catches its own errors.
- **If the server restarts mid-import,** runs left `RUNNING` are marked `FAILED` on startup, so no store stays "importing" forever.
- **Safety net:** an import stops after 400 pages if a store never returns an empty page.

---

## Price tracking logic

The whole rule is one small, tested function, [`prices/price-change.ts`](backend/src/prices/price-change.ts):

```ts
if (lastRecorded === null) return { oldPrice: null, newPrice: current }; // first import: starting record
if (lastRecorded.equals(current)) return null;                           // same price: write nothing
return { oldPrice: lastRecorded, newPrice: current };                    // changed: record it
```

- `lastRecorded` is the newest `PriceHistory` row of the variant (loaded for a whole page in 2 queries).
- `Decimal.equals()` compares exact money values, so `98.0` equals `98.00`.
- `PriceHistory` is append-only: the code only ever inserts into it.
- A starting record (`oldPrice = null`) is not counted as a "change" for the badge or the dashboard.

---

## Error handling

| Situation | What happens |
|---|---|
| Domain does not exist | `400 STORE_UNREACHABLE`, the store is not saved |
| `401` / `403` (store blocks access) | Store saved as `FAILED`: "The store blocks access to its public product data" |
| `404` (no public endpoint) | Store saved as `FAILED`: "It may not be a Shopify store" |
| `429` (rate limited) | Wait for `Retry-After` (up to 2 min) or back off 1s, 2s, 4s; retry up to 3 times. When adding a store: no retries, so the user gets an answer in seconds |
| `5xx` | Same retries as `429` |
| Timeout | Request cancelled after 15s, clear message |
| HTML instead of JSON (e.g. a password page) | "The store returned a web page instead of product data" |
| JSON without a `products` list | "Unexpected format" |
| Missing fields (SKU, compare-at price, images…) | Normalized to `null` / defaults; the import continues |
| Variant without a valid price | That variant is skipped; the rest of the product is saved |

---

## Testing

```bash
cd backend
npm test           # unit tests
npm run test:e2e   # integration tests (real database from .env, fake Shopify)
```

- **Unit tests (50):** domain normalization, the Shopify client (404, 401/403, 429 + retry with `Retry-After` and backoff, HTML, invalid JSON shape, timeout, network failure), the normalizer (with a real Allbirds product), the price rule, the error format.
- **Integration tests (17):** the real import code and database with a fake Shopify:
  - all pages imported, a product repeated across pages is not duplicated
  - re-import creates no duplicates and writes history **only** for the price that changed
  - a third import with no changes writes nothing
  - a `429` on page 2 keeps page 1 and reports it
  - one failing store does not affect another
  - catalog search, every filter, every sort, pagination, validation errors, product details, price history, dashboard counts

---

## Known limitations

- **Shopify rate limits during development.** After many test requests, Shopify answered `429` to my machine for hours, so only part of the catalogs (750 products from tentree and colourpop) could be imported for the screenshots. The importer handles this correctly (it waits, retries, saves the pages it got and reports the rest), and the integration tests cover full imports with a fake Shopify.
- Products removed from a store are not marked as removed; they stay in the catalog.
- Title search uses `ILIKE '%text%'`, which a normal index cannot speed up.
- Imports run inside the API process. If the server stops, the running import is marked failed and must be started again.
- No authentication (not required by the task).

## What I would improve with more time

- A job queue (e.g. BullMQ + Redis) for imports, with scheduled re-syncs and automatic resume.
- A `pg_trgm` trigram index for fast title search.
- Mark products that disappeared from a store as inactive.
- Batch the variant upserts with raw SQL (`INSERT … ON CONFLICT`) for faster imports of very large catalogs.
- A price chart on the product page.
- Cross-store product matching by SKU or title.
- Frontend tests (component tests for the catalog filters and URL state).
