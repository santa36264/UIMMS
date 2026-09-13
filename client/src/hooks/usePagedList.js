import { useCallback, useEffect, useState } from 'react';

/**
 * Generic paginated-list loader for list API modules.
 * `fetcher(params)` must resolve to `{ items, meta }`.
 */
export default function usePagedList(fetcher, { defaultParams = {}, autoFetch = true } = {}) {
  const [data, setData] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(autoFetch);
  const [error, setError] = useState('');
  const [params, setParams] = useState({ page: 1, limit: 20, ...defaultParams });

  const load = useCallback(
    async (p, { silent = false } = {}) => {
      if (!silent) setLoading(true);
      setError('');
      try {
        const body = await fetcher(p);
        setData(body.items || []);
        setMeta(body.meta || {});
        return body;
      } catch (err) {
        setError(err);
        setData([]);
        return null;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [fetcher]
  );

  useEffect(() => {
    if (autoFetch) load(params);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFetch, load, params]);

  const setPage = (page) => setParams((prev) => ({ ...prev, page }));
  const setFilter = (patch) => setParams((prev) => ({ ...prev, page: 1, ...patch }));
  const refresh = useCallback(async () => load(params, { silent: true }), [load, params]);

  return { data, meta, loading, error, params, setPage, setFilter, refresh };
}