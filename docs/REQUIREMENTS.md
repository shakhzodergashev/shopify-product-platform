# Requirements Checklist

Taken from the technical task. **Must** = required. **Could** = bonus, only if time is left.

## 1. Store management

| # | Requirement | Priority |
|---|---|---|
| S1 | Add a store by URL | Must |
| S2 | Accept `allbirds.com`, `www.allbirds.com`, `https://www.allbirds.com/` and normalize to one domain | Must |
| S3 | Before saving, verify that `/products.json` works | Must |
| S4 | Save metadata: name, currency, country, domain (from `/meta.json` or the home page) | Must |
| S5 | Reject a store that already exists | Must |
| S6 | List stores with import status: `pending`, `importing`, `completed`, `failed` | Must |
| S7 | Show products count and last import time per store | Must |
| S8 | Start a new import manually | Must |
| S9 | Remove a store | Must |
| S10 | If a store blocks us (401, 404, 429, HTML instead of JSON), save it with an error status and show a clear message. Never crash | Must |

## 2. Product import

| # | Requirement | Priority |
|---|---|---|
| I1 | Fetch `/products.json?limit=250&page={n}` until an empty list. No fixed page count | Must |
| I2 | Import the whole catalog, not only page 1 | Must |
| I3 | Product: title, handle, vendor, product type, tags, description, created and updated dates | Must |
| I4 | All images (URL, position) | Must |
| I5 | All variants: Shopify ID, title, SKU, price, compare-at price, availability, options | Must |
| I6 | Missing fields (SKU, compare-at price…) do not break the import | Must |
| I7 | All mapping in one place; the frontend never sees raw Shopify data | Must |
| I8 | ImportRun log: start, end, status, pages, products, variants | Must |
| I9 | Handle unavailable stores, HTTP errors, timeouts, bad responses; save error details on the ImportRun | Must |
| I10 | No duplicates: upsert on `(storeId, shopifyProductId)` and `(storeId, shopifyVariantId)` | Must |
| I11 | Short delay between pages; batched writes in transactions | Must |
| I12 | One store failing does not affect others | Must |
| I13 | Retry with exponential backoff (429 and temporary errors) | Could |
| I14 | Import progress in the UI (page 3, 750 products…) | Could |

## 3. Product catalog

| # | Requirement | Priority |
|---|---|---|
| C1 | One list with products from all stores | Must |
| C2 | Card: image, title, store name, lowest variant price, availability | Must |
| C3 | Search by title, case-insensitive | Must |
| C4 | Filter by store (one or several), price range, availability | Must |
| C5 | Sort by price (asc/desc) and title (A–Z / Z–A) | Must |
| C6 | Server-side pagination; API returns one page and the total count | Must |
| C7 | Search, filters, sort and page work together and live in the URL | Must |
| C8 | Product page: all images, all variants, price history | Must |
| C9 | Database indexes for search, filters and sorting | Must |

## 4. Price tracking

| # | Requirement | Priority |
|---|---|---|
| P1 | Record each variant's price on import (first import = starting record, `oldPrice = null`; see decision D3) | Must |
| P2 | Compare with the most recent record for the same variant | Must |
| P3 | Create a record only when the price changed | Must |
| P4 | Store old price, new price, date of change | Must |
| P5 | Never update or delete price records | Must |
| P6 | Show each variant's history on the product page (table or chart) | Must |
| P7 | Mark products with recent price changes in the catalog | Must |

## 5. Dashboard

| # | Requirement | Priority |
|---|---|---|
| D1 | Number of stores | Must |
| D2 | Number of products and variants | Must |
| D3 | Number of products with price changes | Must |
| D4 | Time of last successful import | Must |
| D5 | 10 most recent price changes; stores with failed imports | Could |

## 6. Technical

| # | Requirement | Priority |
|---|---|---|
| T1 | REST API: `POST /stores`, `GET /stores`, `DELETE /stores/:id`, `POST /stores/:id/import`, `GET /products`, `GET /products/:id`, `GET /products/:id/price-history`, `GET /dashboard` | Must |
| T2 | Validate all input (class-validator) | Must |
| T3 | Errors as `{ error: { code, message } }` with correct HTTP status | Must |
| T4 | Modules: stores, import, products, prices, dashboard | Must |
| T5 | No business logic in controllers or UI components | Must |
| T6 | All config in environment variables (database URL, ports, timeouts) | Must |
| T7 | Docker Compose starts database, backend and frontend with one command | Must |
| T8 | Unit tests for normalization, deduplication, price tracking | Could |

## 7. Deliverables

- GitHub repository
- README: setup and run steps (running in a few minutes), what is unfinished and why
- `.env.example`
- Docker Compose
- Prisma schema and migrations
- Screenshots or a short video
- Architecture notes: database design, import flow, price tracking logic, improvements with more time
