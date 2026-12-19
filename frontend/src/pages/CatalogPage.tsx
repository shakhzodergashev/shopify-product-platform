import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Paginated, ProductCard, Store } from '../api/types';
import { Box, Empty, ErrorBox, Loading, Pagination } from '../components/ui';
import { formatMoney } from '../lib/format';
import { useApi } from '../lib/useApi';

// The URL is the single source of truth for the catalog view:
//   /?search=runner&storeIds=1,2&minPrice=50&maxPrice=150&available=true&sort=price_asc&page=2
// Reloading or sharing the link shows exactly the same results.
const FILTER_KEYS = ['search', 'storeIds', 'minPrice', 'maxPrice', 'available', 'sort', 'page'];

const SORTS = [
  { value: 'title_asc', label: 'Title: A to Z' },
  { value: 'title_desc', label: 'Title: Z to A' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];

export function CatalogPage() {
  const [params, setParams] = useSearchParams();

  // Send the same filters to the API (only the keys it knows).
  const apiQuery = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = params.get(key);
    if (value) apiQuery.set(key, value);
  }
  const products = useApi<Paginated<ProductCard>>(`/products?${apiQuery.toString()}`);
  const stores = useApi<Store[]>('/stores');

  const selectedStores = (params.get('storeIds') ?? '').split(',').filter(Boolean);

  // Change some filters in the URL. Any filter change goes back to page 1.
  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  }

  function toggleStore(id: string) {
    const ids = selectedStores.includes(id)
      ? selectedStores.filter((s) => s !== id)
      : [...selectedStores, id];
    update({ storeIds: ids.join(',') });
  }

  return (
    <div className="flex flex-wrap items-start gap-6">
      <aside className="w-full sm:w-64">
        <Box className="flex flex-col gap-5">
          {/* key: reset the typed values when the URL changes (e.g. "Clear filters") */}
          <SearchAndPrice key={params.toString()} params={params} onApply={update} />

          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Store</legend>
            <div className="flex flex-col gap-2 text-sm">
              {stores.data?.map((store) => (
                <label key={store.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedStores.includes(String(store.id))}
                    onChange={() => toggleStore(String(store.id))}
                  />
                  {store.name}
                </label>
              ))}
              {stores.data?.length === 0 && <span className="text-slate-600">No stores yet</span>}
            </div>
          </fieldset>

          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={params.get('available') === 'true'}
              onChange={(e) => update({ available: e.target.checked ? 'true' : null })}
            />
            In stock only
          </label>

          <label className="flex flex-col gap-1 text-sm font-semibold">
            Sort by
            <select
              value={params.get('sort') ?? 'title_asc'}
              onChange={(e) => update({ sort: e.target.value })}
              className="h-10 rounded-lg border border-slate-300 bg-white px-2 font-normal"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>

          <button
            onClick={() => setParams(new URLSearchParams())}
            className="h-10 rounded-lg border border-slate-300 text-sm font-medium hover:bg-slate-50"
          >
            Clear filters
          </button>
        </Box>
      </aside>

      <section className="min-w-0 flex-1 basis-96">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-bold">Catalog</h1>
          {products.data && (
            <span className="text-sm text-slate-600">{products.data.meta.total} products</span>
          )}
        </div>

        {products.error && <ErrorBox message={products.error.message} />}
        {products.loading && !products.data && <Loading />}
        {products.data?.data.length === 0 && (
          <Empty>No products match. Try other filters, or import a store first.</Empty>
        )}

        {products.data && products.data.data.length > 0 && (
          <div className={`grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4 ${products.loading ? 'opacity-60' : ''}`}>
            {products.data.data.map((p) => (
              <ProductCardView key={p.id} product={p} />
            ))}
          </div>
        )}

        {products.data && (
          <Pagination
            page={products.data.meta.page}
            totalPages={products.data.meta.totalPages}
            onChange={(page) => update({ page: String(page) })}
          />
        )}
      </section>
    </div>
  );
}

// Search and price are typed, so they apply on "Apply" (not on every key press).
function SearchAndPrice({
  params,
  onApply,
}: {
  params: URLSearchParams;
  onApply: (changes: Record<string, string | null>) => void;
}) {
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [minPrice, setMinPrice] = useState(params.get('minPrice') ?? '');
  const [maxPrice, setMaxPrice] = useState(params.get('maxPrice') ?? '');

  function submit(event: FormEvent) {
    event.preventDefault();
    onApply({ search: search.trim(), minPrice, maxPrice });
  }

  const input = 'h-10 w-full rounded-lg border border-slate-300 px-3 text-sm';
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Search
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Product title" className={`${input} font-normal`} />
      </label>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Price</legend>
        <div className="flex items-center gap-2">
          <input type="number" min="0" step="0.01" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder="Min" aria-label="Minimum price" className={input} />
          <span className="text-slate-600">–</span>
          <input type="number" min="0" step="0.01" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="Max" aria-label="Maximum price" className={input} />
        </div>
      </fieldset>
      <button type="submit" className="h-10 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700">
        Apply
      </button>
    </form>
  );
}

function ProductCardView({ product }: { product: ProductCard }) {
  return (
    <Link
      to={`/products/${product.id}`}
      className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white hover:shadow-md"
    >
      <div className="aspect-square bg-slate-100">
        {product.image ? (
          <img src={product.image} alt={product.title} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-600">No image</div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <span className="text-xs font-medium text-slate-600">{product.store.name}</span>
        <h2 className="line-clamp-2 text-sm font-semibold">{product.title}</h2>
        <span className="mt-auto pt-1 font-bold">{formatMoney(product.price, product.store.currency)}</span>
        <div className="flex flex-wrap gap-1">
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              product.available ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-700'
            }`}
          >
            {product.available ? 'In stock' : 'Sold out'}
          </span>
          {product.recentPriceChange && (
            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800">
              Price changed
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
