import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import type { ImportRun, Store } from '../api/types';
import { Box, Empty, ErrorBox, Loading, StatusBadge } from '../components/ui';
import { formatDate } from '../lib/format';
import { useApi } from '../lib/useApi';

export function StoresPage() {
  const stores = useApi<Store[]>('/stores');
  const [domain, setDomain] = useState('');
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<number, ImportRun>>({});

  const { reload } = stores;
  // e.g. "5,7": a plain string, so the effect below only restarts when the list really changes.
  const importingIds = (stores.data ?? [])
    .filter((s) => s.status === 'IMPORTING')
    .map((s) => s.id)
    .join(',');

  // While any import runs: refresh every 3 seconds and show its progress.
  useEffect(() => {
    if (!importingIds) return;
    const ids = importingIds.split(',').map(Number);
    const timer = setInterval(async () => {
      const runs = await Promise.all(
        ids.map((id) => api.get<ImportRun[]>(`/stores/${id}/imports`).catch(() => [])),
      );
      setProgress(Object.fromEntries(runs.filter((r) => r.length).map((r) => [r[0].storeId, r[0]])));
      reload();
    }, 3000);
    return () => clearInterval(timer);
  }, [importingIds, reload]);

  async function addStore(event: FormEvent) {
    event.preventDefault();
    setAdding(true);
    setMessage(null);
    try {
      const store = await api.post<Store>('/stores', { domain });
      setDomain('');
      setMessage(store.lastError ? `Added "${store.name}", but: ${store.lastError}` : `Added "${store.name}".`);
      stores.reload();
    } catch (error) {
      setMessage((error as ApiError).message);
    } finally {
      setAdding(false);
    }
  }

  async function startImport(store: Store) {
    setMessage(null);
    try {
      await api.post(`/stores/${store.id}/import`);
      stores.reload();
    } catch (error) {
      setMessage((error as ApiError).message);
    }
  }

  async function removeStore(store: Store) {
    if (!confirm(`Remove ${store.domain} and all its products?`)) return;
    try {
      await api.delete(`/stores/${store.id}`);
      stores.reload();
    } catch (error) {
      setMessage((error as ApiError).message);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Stores</h1>

      <Box>
        <form onSubmit={addStore} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Store domain
            <input
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="e.g. allbirds.com"
              required
              className="h-10 w-72 rounded-lg border border-slate-300 px-3 font-normal"
            />
          </label>
          <button
            type="submit"
            disabled={adding}
            className="h-10 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {adding ? 'Checking store…' : 'Add store'}
          </button>
        </form>
        {message && <p className="mt-3 text-sm text-slate-700">{message}</p>}
      </Box>

      <Box>
        {stores.loading && !stores.data && <Loading />}
        {stores.error && <ErrorBox message={stores.error.message} />}
        {stores.data?.length === 0 && <Empty>No stores yet. Add one above.</Empty>}
        {stores.data && stores.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="py-2 pr-3">Store</th>
                  <th className="py-2 pr-3">Currency</th>
                  <th className="py-2 pr-3">Products</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Last import</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {stores.data.map((store) => {
                  const run = progress[store.id];
                  return (
                    <tr key={store.id} className="border-b border-slate-100 align-top last:border-0">
                      <td className="py-3 pr-3">
                        <div className="font-semibold">{store.name}</div>
                        <div className="text-xs text-slate-600">{store.domain}</div>
                      </td>
                      <td className="py-3 pr-3">{store.currency ?? '—'}</td>
                      <td className="py-3 pr-3">{store.productsCount}</td>
                      <td className="py-3 pr-3">
                        <StatusBadge status={store.status} />
                        {store.status === 'IMPORTING' && run && (
                          <div className="mt-1 text-xs text-slate-600">
                            page {run.pagesCount}, {run.productsCount} products
                          </div>
                        )}
                        {store.lastError && store.status !== 'IMPORTING' && (
                          <div className="mt-1 max-w-xs text-xs text-orange-800">{store.lastError}</div>
                        )}
                      </td>
                      <td className="py-3 pr-3">{formatDate(store.lastImportAt)}</td>
                      <td className="py-3">
                        <div className="flex gap-2">
                          <button
                            onClick={() => startImport(store)}
                            disabled={store.status === 'IMPORTING'}
                            className="h-9 rounded-lg border border-indigo-600 px-3 text-xs font-semibold text-indigo-700 disabled:opacity-40"
                          >
                            {store.status === 'IMPORTING' ? 'Importing…' : 'Import'}
                          </button>
                          <button
                            onClick={() => removeStore(store)}
                            disabled={store.status === 'IMPORTING'}
                            className="h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 disabled:opacity-40"
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Box>
    </div>
  );
}
