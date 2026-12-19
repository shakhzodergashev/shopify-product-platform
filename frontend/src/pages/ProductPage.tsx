import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import type { PriceHistory, ProductDetail } from '../api/types';
import { Box, Empty, ErrorBox, Loading } from '../components/ui';
import { formatDate, formatMoney, htmlToText } from '../lib/format';
import { useApi } from '../lib/useApi';

export function ProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const product = useApi<ProductDetail>(`/products/${id}`);
  const history = useApi<PriceHistory>(`/products/${id}/price-history`);
  const [imageIndex, setImageIndex] = useState(0);

  if (product.loading && !product.data) return <Loading />;
  if (product.error) return <ErrorBox message={product.error.message} />;
  if (!product.data) return null;

  const p = product.data;
  const currency = p.store.currency;
  const mainImage = p.images[imageIndex] ?? p.images[0];
  const changes = history.data?.variants.flatMap((v) =>
    v.history.map((h) => ({ ...h, variant: v.title })),
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Back keeps the catalog filters (they are in the previous URL). */}
      <button
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
        className="self-start text-sm font-medium text-indigo-700 hover:underline"
      >
        ← Back
      </button>

      <div className="flex flex-wrap gap-6">
        {/* Images */}
        <div className="w-full max-w-md">
          <div className="aspect-square overflow-hidden rounded-xl bg-slate-100">
            {mainImage ? (
              <img src={mainImage.src} alt={p.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-600">No image</div>
            )}
          </div>
          {p.images.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {p.images.map((img, i) => (
                <button
                  key={img.src}
                  onClick={() => setImageIndex(i)}
                  aria-label={`Show image ${i + 1}`}
                  className={`h-16 w-16 overflow-hidden rounded-lg border-2 ${i === imageIndex ? 'border-indigo-600' : 'border-transparent'}`}
                >
                  <img src={img.src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info + variants */}
        <div className="flex min-w-0 flex-1 basis-80 flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="text-sm text-slate-600">
              {p.store.name}
              {p.vendor && ` · ${p.vendor}`}
              {p.productType && ` · ${p.productType}`}
            </span>
            <h1 className="text-3xl font-bold">{p.title}</h1>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-2xl font-bold">from {formatMoney(p.price, currency)}</span>
              {p.lastPriceChangeAt && (
                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800">
                  Price changed {formatDate(p.lastPriceChangeAt)}
                </span>
              )}
            </div>
            {p.description && <p className="text-sm text-slate-700">{htmlToText(p.description)}</p>}
          </div>

          <Box>
            <h2 className="mb-3 font-semibold">Variants ({p.variants.length})</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead className="text-xs text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="py-2 pr-3">Variant</th>
                    <th className="py-2 pr-3">SKU</th>
                    <th className="py-2 pr-3">Price</th>
                    <th className="py-2">Available</th>
                  </tr>
                </thead>
                <tbody>
                  {p.variants.map((v) => (
                    <tr key={v.id} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 pr-3 font-medium">{v.title}</td>
                      <td className="py-2 pr-3 text-slate-600">{v.sku ?? '—'}</td>
                      <td className="py-2 pr-3">
                        {formatMoney(v.price, currency)}
                        {v.compareAtPrice && (
                          <span className="ml-2 text-xs text-slate-600 line-through">
                            {formatMoney(v.compareAtPrice, currency)}
                          </span>
                        )}
                      </td>
                      <td className={`py-2 ${v.available ? 'text-green-800' : 'text-slate-600'}`}>
                        {v.available ? 'Yes' : 'No'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Box>
        </div>
      </div>

      {/* Price history */}
      <Box>
        <h2 className="mb-1 font-semibold">Price history</h2>
        <p className="mb-3 text-xs text-slate-600">
          The first row of each variant is its starting price from the first import.
        </p>
        {history.error && <ErrorBox message={history.error.message} />}
        {history.loading && !history.data && <Loading />}
        {changes?.length === 0 && <Empty>No price records yet.</Empty>}
        {changes && changes.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-xs text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="py-2 pr-3">Variant</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Old price</th>
                  <th className="py-2">New price</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((c, i) => (
                  <tr key={i} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3 font-medium">{c.variant}</td>
                    <td className="py-2 pr-3">{formatDate(c.changedAt)}</td>
                    <td className="py-2 pr-3 text-slate-600">
                      {c.oldPrice ? formatMoney(c.oldPrice, currency) : '— (first import)'}
                    </td>
                    <td className="py-2 font-semibold">{formatMoney(c.newPrice, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Box>
    </div>
  );
}
