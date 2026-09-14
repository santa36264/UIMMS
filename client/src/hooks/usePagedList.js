import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Generic paginated-list loader for list API modules.
 *
 * `fetcher(params)` must resolve to `{ data: [...], meta }`.
 *
 * THE FLICKER FIX
 * ───────────────
 * The original version put `fetcher` in useCallback's dependency array.
 * Because every call site passes an inline arrow `(p) => listFoo(p)`, the
 * function reference is brand-new on every render → `load` recreates →
 * useEffect fires → infinite re-fetch / flicker loop.
 *
 * Solution: keep the latest fetcher in a ref so `load` never needs to
 * re-create, and remove `fetcher` from every dependency array entirely.
 */
export default function usePagedList(fetcher, { defaultParams = {}, autoFetch = true } = {}) {
  // Always keep the latest fetcher callable without it being a dependency.
  const fetcherRef = useRef(fetcher);
  useEffect(() => { fetcherRef.current = fetcher; }); // no deps → runs after every render but never triggers effects

  const [data,    setData]    = useState([]);
  const [meta,    setMeta]    = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(autoFetch);
  const [error,   setError]   = useState('');
  const [params,  setParams]  = useState({ page: 1, limit: 20, ...defaultParams });

  // `load` is stable for the lifetime of the component — fetcherRef never
  // changes identity so this callback never needs to be recreated.
  const load = useCallback(
    async (p, { silent = false } = {}) => {
      if (!silent) setLoading(true);
      setError('');
      try {
        const body = await fetcherRef.current(p);
        setData(body?.data || []);
        setMeta(body?.meta || { page: p?.page ?? 1, limit: p?.limit ?? 20, total: 0, totalPages: 0 });
        return body;
      } catch (err) {
        setError(err);
        setData([]);
        return null;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [] // stable — intentionally no deps
  );

  // Only re-fetch when params actually changes (object identity is updated by
  // setPage / setFilter which always create a new object).
  useEffect(() => {
    if (autoFetch) load(params);
    // `load` is stable; `params` changes only when the user pages/filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]); // ← removed `load` and `autoFetch` — they don't change

  // Initial fetch when autoFetch transitions from false→true (edge case).
  const autoFetchRef = useRef(autoFetch);
  useEffect(() => {
    if (autoFetch && !autoFetchRef.current) {
      autoFetchRef.current = true;
      load(params);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFetch]);

  const setPage   = useCallback((page)  => setParams((prev) => ({ ...prev, page })), []);
  const setFilter = useCallback((patch) => setParams((prev) => ({ ...prev, page: 1, ...patch })), []);
  const refresh   = useCallback(() => load(params), [load, params]);

  return { data, meta, loading, error, params, setPage, setFilter, refresh };
}
