// The RAW shapes Shopify sends us. Only the import's normalizer should use these;
// the rest of the app (and the frontend) uses our own database models.
// Fields are optional/nullable on purpose: stores send inconsistent data.

export interface ShopifyVariant {
  id: number;
  title?: string | null;
  sku?: string | null;
  price?: string | null; // a string, like "98.00"
  compare_at_price?: string | null;
  available?: boolean | null;
  option1?: string | null;
  option2?: string | null;
  option3?: string | null;
}

export interface ShopifyImage {
  src: string;
  position?: number | null;
}

export interface ShopifyOption {
  name: string;
  position?: number | null;
}

export interface ShopifyProduct {
  id: number;
  title?: string | null;
  handle?: string | null;
  body_html?: string | null;
  vendor?: string | null;
  product_type?: string | null;
  tags?: string[] | string | null; // usually an array, some stores send "a, b, c"
  created_at?: string | null;
  updated_at?: string | null;
  variants?: ShopifyVariant[] | null;
  images?: ShopifyImage[] | null;
  options?: ShopifyOption[] | null;
}

export interface ShopifyProductsResponse {
  products: ShopifyProduct[];
}

export interface ShopifyMeta {
  name?: string | null;
  currency?: string | null;
  country?: string | null;
}

// What our app keeps from /meta.json
export interface StoreMeta {
  name: string;
  currency: string | null;
  country: string | null;
}
