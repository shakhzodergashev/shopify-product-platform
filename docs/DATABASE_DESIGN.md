# Database Design

**Status: approved (2026-12-18).**

Based on real data from `https://www.allbirds.com/products.json` and `/meta.json` (checked 2026-12-18).

## What the real data showed

| Real data | What it means for us |
|---|---|
| `"id": 7216610836560` | Too big for `Int` (max about 2.1 billion) |
| `"price": "112.00"` | Price is a string, so we must convert it |
| `"compare_at_price": "140.00"` or `null` | Optional field |
| `"sku"` can be empty | Optional field |
| `"tags": [...]` | A list, stored as `String[]` |
| variant `"option1": "8"` + product `options: [{ "name": "Size" }]` | Join into `{ "Size": "8" }` |
| variant `"available": false` | Product is available if **any** variant is |
| `"body_html": "<p>..."` | Description is HTML |
| meta.json: `name`, `currency`, `country` | Store metadata |

## Relationships

```
Store 1 ─── N ImportRun        (each import attempt is logged)
Store 1 ─── N Product
Product 1 ─── N ProductImage
Product 1 ─── N Variant
Variant 1 ─── N PriceHistory   (append-only)
```

## Tables

### Store
| Field | Type | Notes |
|---|---|---|
| id | Int, auto | primary key |
| domain | String, unique | normalized, like `allbirds.com` |
| name | String | from meta.json |
| currency | String? | |
| country | String? | |
| status | enum `PENDING`, `IMPORTING`, `COMPLETED`, `FAILED` | |
| lastError | String? | clear message for the user |
| lastImportAt | DateTime? | |
| productsCount | Int, default 0 | updated after each import |
| createdAt | DateTime | |

### ImportRun
| Field | Type | Notes |
|---|---|---|
| id, storeId | | |
| status | enum `RUNNING`, `SUCCESS`, `FAILED` | |
| startedAt, finishedAt? | DateTime | |
| pagesCount, productsCount, variantsCount | Int | |
| error | String? | |

### Product
| Field | Type | Notes |
|---|---|---|
| id, storeId | | |
| shopifyId | String | decision ① |
| title, handle | String | |
| vendor?, productType?, description? | String | |
| tags | String[] | |
| minPrice | Decimal(10,2)? | lowest variant price, decision ③. Nullable in case a product has no variants |
| available | Boolean | true if any variant is available |
| lastPriceChangeAt | DateTime? | decision ④ |
| shopifyCreatedAt, shopifyUpdatedAt | DateTime? | |
| createdAt, updatedAt | DateTime | |
| unique | `(storeId, shopifyId)` | |

### ProductImage
id, productId, src, position

### Variant
| Field | Type | Notes |
|---|---|---|
| id, productId, storeId | | storeId for the unique key |
| shopifyId | String | |
| title, sku? | String | |
| price | Decimal(10,2) | decision ② |
| compareAtPrice | Decimal? | |
| available | Boolean | |
| options | Json | `{ "Size": "8" }` |
| unique | `(storeId, shopifyId)` | |

### PriceHistory (append-only)
| Field | Type | Notes |
|---|---|---|
| id, variantId | | |
| oldPrice | Decimal? | `null` on first import (decision D3) |
| newPrice | Decimal | |
| changedAt | DateTime | |

## Key decisions

1. **Shopify IDs as `String`.** Too big for `Int`. `BigInt` cannot be turned into JSON by `JSON.stringify`, so every response would need extra code. We never do math with IDs.
2. **Money as `Decimal(10,2)`, never `Float`.** Floats are not exact (`0.1 + 0.2 = 0.30000000000000004`), so we could record fake price changes.
3. **`minPrice` stored on Product.** Calculated once during import, so catalog sorting and filtering stay simple and fast. Trade-off: the same information lives in two places, but only the import writes it.
4. **`lastPriceChangeAt` on Product.** Used for the catalog badge and the dashboard count. Set only on real changes, not on the starting record.
5. **`storeId` in the unique keys.** "Unique within one store." This is what makes upsert work.
6. **Deleting a store cascades** to products, variants, images, history and import runs. "Never delete history" applies to the import, which never edits or deletes history rows. Removing a whole store is a separate user action.
7. **Indexes.**
   - Product: `minPrice`, `title`, `available`, `lastPriceChangeAt`. No separate `storeId` index: the unique key `(storeId, shopifyId)` already starts with `storeId`, so PostgreSQL can use it for store filters
   - PriceHistory: `(variantId, changedAt)`
   - Title search uses `ILIKE '%text%'`, which a normal index cannot speed up. A trigram (`pg_trgm`) index would. We add it only if there is time.

## Questions to check understanding

1. Why not `@unique` on `shopifyId` alone?
2. What could go wrong if `price` were a `Float`?
3. Why store `minPrice` instead of calculating it every time?
