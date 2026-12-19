import { Prisma } from '../generated/prisma/client.js';
import type {
  ShopifyProduct,
  ShopifyVariant,
} from '../shopify/shopify.types.js';

// ALL mapping from Shopify's raw data to our internal model lives in this file.
// Pure functions: no database, no HTTP, so they are easy to test.

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

export interface NormalizedVariant {
  shopifyId: string;
  title: string;
  sku: string | null;
  price: Decimal;
  compareAtPrice: Decimal | null;
  available: boolean;
  options: Record<string, string>; // { "Size": "8", "Color": "Black" }
}

export interface NormalizedProduct {
  shopifyId: string;
  title: string;
  handle: string;
  vendor: string | null;
  productType: string | null;
  description: string | null;
  tags: string[];
  minPrice: Decimal | null;
  available: boolean;
  shopifyCreatedAt: Date | null;
  shopifyUpdatedAt: Date | null;
  images: { src: string; position: number }[];
  variants: NormalizedVariant[];
}

/** Returns null if the product is unusable (no id). Never throws on missing fields. */
export function normalizeProduct(
  raw: ShopifyProduct,
): NormalizedProduct | null {
  if (raw?.id === undefined || raw?.id === null) return null;

  // Option names live on the product: options[0].name = "Size" -> variant.option1
  const optionNames = (raw.options ?? []).map((o) => o?.name);

  const variants = (raw.variants ?? [])
    .map((v) => normalizeVariant(v, optionNames))
    .filter((v): v is NormalizedVariant => v !== null);

  return {
    shopifyId: String(raw.id), // too big for Int, see docs/DATABASE_DESIGN.md
    title: cleanText(raw.title) ?? 'Untitled product',
    handle: cleanText(raw.handle) ?? String(raw.id),
    vendor: cleanText(raw.vendor),
    productType: cleanText(raw.product_type),
    description: cleanText(raw.body_html),
    tags: normalizeTags(raw.tags),
    minPrice: lowestPrice(variants),
    available: variants.some((v) => v.available), // available if ANY variant is
    shopifyCreatedAt: parseDate(raw.created_at),
    shopifyUpdatedAt: parseDate(raw.updated_at),
    images: (raw.images ?? [])
      .filter((img) => typeof img?.src === 'string' && img.src !== '')
      .map((img, index) => ({
        src: img.src,
        position: img.position ?? index + 1,
      })),
    variants,
  };
}

/** Returns null if the variant has no id or no valid price (price is required). */
export function normalizeVariant(
  raw: ShopifyVariant,
  optionNames: (string | undefined)[] = [],
): NormalizedVariant | null {
  if (raw?.id === undefined || raw?.id === null) return null;
  const price = parsePrice(raw.price);
  if (price === null) return null;

  // option1/2/3 -> { "Size": "8" }. Use "Option 1" if the store gave no name.
  const options: Record<string, string> = {};
  [raw.option1, raw.option2, raw.option3].forEach((value, i) => {
    if (value !== null && value !== undefined && value !== '') {
      options[optionNames[i] || `Option ${i + 1}`] = value;
    }
  });

  return {
    shopifyId: String(raw.id),
    title: cleanText(raw.title) ?? 'Default',
    sku: cleanText(raw.sku), // "" or missing -> null
    price,
    compareAtPrice: parsePrice(raw.compare_at_price),
    available: raw.available === true,
    options,
  };
}

/** "98.00" -> Decimal(98.00). Missing, empty, negative or not a number -> null. */
export function parsePrice(
  value: string | number | null | undefined,
): Decimal | null {
  if (value === null || value === undefined || value === '') return null;
  try {
    const price = new Decimal(value);
    return price.isFinite() && !price.isNegative()
      ? price.toDecimalPlaces(2)
      : null;
  } catch {
    return null; // "abc" -> Decimal throws
  }
}

/** Most stores send an array; some send "a, b, c". */
export function normalizeTags(
  tags: string[] | string | null | undefined,
): string[] {
  const list = Array.isArray(tags)
    ? tags
    : typeof tags === 'string'
      ? tags.split(',')
      : [];
  return list.map((t) => String(t).trim()).filter((t) => t !== '');
}

function lowestPrice(variants: NormalizedVariant[]): Decimal | null {
  if (variants.length === 0) return null;
  return Decimal.min(...variants.map((v) => v.price));
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function cleanText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text === '' ? null : text;
}
