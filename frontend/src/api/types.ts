// Shapes returned by our backend API (not raw Shopify data).

export type StoreStatus = 'PENDING' | 'IMPORTING' | 'COMPLETED' | 'FAILED';

export interface Store {
  id: number;
  domain: string;
  name: string;
  currency: string | null;
  country: string | null;
  status: StoreStatus;
  lastError: string | null;
  lastImportAt: string | null;
  productsCount: number;
  createdAt: string;
}

export interface ImportRun {
  id: number;
  storeId: number;
  status: 'RUNNING' | 'SUCCESS' | 'FAILED';
  startedAt: string;
  finishedAt: string | null;
  pagesCount: number;
  productsCount: number;
  variantsCount: number;
  error: string | null;
}

export interface StoreRef {
  id: number;
  name: string;
  domain: string;
  currency: string | null;
}

export interface ProductCard {
  id: number;
  title: string;
  handle: string;
  vendor: string | null;
  price: string | null; // "98.00"
  available: boolean;
  image: string | null;
  store: StoreRef;
  lastPriceChangeAt: string | null;
  recentPriceChange: boolean;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface Variant {
  id: number;
  shopifyId: string;
  title: string;
  sku: string | null;
  price: string;
  compareAtPrice: string | null;
  available: boolean;
  options: Record<string, string>;
}

export interface ProductDetail {
  id: number;
  title: string;
  vendor: string | null;
  productType: string | null;
  description: string | null;
  tags: string[];
  price: string | null;
  available: boolean;
  lastPriceChangeAt: string | null;
  store: StoreRef;
  images: { src: string; position: number }[];
  variants: Variant[];
}

export interface PriceHistory {
  productId: number;
  variants: {
    variantId: number;
    title: string;
    currentPrice: string;
    history: { oldPrice: string | null; newPrice: string; changedAt: string }[];
  }[];
}

export interface Dashboard {
  storesCount: number;
  productsCount: number;
  variantsCount: number;
  productsWithPriceChanges: number;
  priceChangesCount: number;
  lastSuccessfulImportAt: string | null;
  lastSuccessfulImportStore: { id: number; name: string } | null;
  recentPriceChanges: {
    productId: number;
    productTitle: string;
    variantTitle: string;
    storeName: string;
    currency: string | null;
    oldPrice: string | null;
    newPrice: string;
    changedAt: string;
  }[];
  failedStores: Pick<Store, 'id' | 'domain' | 'name' | 'lastError' | 'lastImportAt'>[];
}
