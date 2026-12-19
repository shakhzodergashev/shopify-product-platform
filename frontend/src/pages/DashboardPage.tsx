import { Link } from 'react-router';
import type { Dashboard } from '../api/types';
import { Box, Empty, ErrorBox, Loading } from '../components/ui';
import { formatDate, formatMoney } from '../lib/format';
import { useApi } from '../lib/useApi';

export function DashboardPage() {
  const { data, error, loading } = useApi<Dashboard>('/dashboard');

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error.message} />;
  if (!data) return null;

  const stats = [
    { label: 'Stores', value: data.storesCount },
    { label: 'Products', value: data.productsCount.toLocaleString('en-US') },
    { label: 'Variants', value: data.variantsCount.toLocaleString('en-US') },
    { label: 'Products with price changes', value: data.productsWithPriceChanges },
    { label: 'Last successful import', value: formatDate(data.lastSuccessfulImportAt), small: true },
  ];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        {stats.map((s) => (
          <Box key={s.label} className="flex flex-col gap-1">
            <span className="text-sm font-medium text-slate-600">{s.label}</span>
            <span className={s.small ? 'pt-1 text-lg font-bold' : 'text-3xl font-bold'}>{s.value}</span>
          </Box>
        ))}
      </div>

      <Box>
        <h2 className="mb-3 font-semibold">Recent price changes</h2>
        {data.recentPriceChanges.length === 0 ? (
          <Empty>No price changes detected yet. They appear after a re-import.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Store</th>
                  <th className="py-2 pr-3">Change</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody>
                {data.recentPriceChanges.map((c, i) => (
                  <tr key={i} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3">
                      <Link to={`/products/${c.productId}`} className="font-medium text-indigo-700 hover:underline">
                        {c.productTitle}
                      </Link>
                      <div className="text-xs text-slate-600">{c.variantTitle}</div>
                    </td>
                    <td className="py-2 pr-3">{c.storeName}</td>
                    <td className="py-2 pr-3">
                      {formatMoney(c.oldPrice, c.currency)} → <strong>{formatMoney(c.newPrice, c.currency)}</strong>
                    </td>
                    <td className="py-2">{formatDate(c.changedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Box>

      {data.failedStores.length > 0 && (
        <Box>
          <h2 className="mb-3 font-semibold">Stores with failed imports</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {data.failedStores.map((s) => (
              <li key={s.id}>
                <span className="font-semibold">{s.name}</span>{' '}
                <span className="text-slate-600">({s.domain})</span>
                <div className="text-xs text-orange-800">{s.lastError}</div>
              </li>
            ))}
          </ul>
        </Box>
      )}
    </div>
  );
}
