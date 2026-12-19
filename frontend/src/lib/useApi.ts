import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';

interface Result<T> {
  key?: string; // which request this result belongs to
  data?: T;
  error?: ApiError;
}

/**
 * Loads `path` from the API and reloads when the path changes.
 * Returns { data, error, loading, reload }.
 * While a new request runs, the previous data stays visible (no flicker).
 */
export function useApi<T>(path: string) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<Result<T>>({});
  const key = `${path}#${version}`;

  useEffect(() => {
    let cancelled = false; // ignore old answers if the path changed meanwhile
    api
      .get<T>(path)
      .then((data) => !cancelled && setResult({ key, data }))
      .catch((error: ApiError) => !cancelled && setResult({ key, error }));
    return () => {
      cancelled = true;
    };
  }, [key, path]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  // Loading = we don't have the answer for the CURRENT request yet.
  const loading = result.key !== key;
  return { data: result.data, error: loading ? undefined : result.error, loading, reload };
}
