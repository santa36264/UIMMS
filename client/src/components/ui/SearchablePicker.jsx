import { useCallback, useEffect, useRef, useState } from 'react';
import SearchBar from './SearchBar';

/**
 * Server-backed searchable picker (G4 selector scalability).
 *
 * Never loads the full dataset — every keystroke (debounced via SearchBar)
 * triggers a fresh server request, results are shown as one small page with
 * Prev/Next, and selection is done from that single page.
 *
 * Composable contract:
 *  - `fetcher(params)` must resolve to `{ data: [...], meta }` (list API body).
 *  - `baseParams` are merged with `search` / `page` / `limit` on each request.
 *  - `getLabel(item)` renders each row.
 *
 * Stability: props that appear in a fetch are mirrored into a ref (the
 * usePagedList flicker-fix pattern) and the fetch effect keys on
 * `baseKey = JSON.stringify(baseParams)` — created inline objects are safe
 * because the string is value-comparison. A request-id ref drops stale
 * responses so a fast search never overwrites a newer one.
 */
export default function SearchablePicker({
  label,
  name,
  value,
  onChange,
  fetcher,
  baseParams = {},
  getLabel,
  placeholder = 'Search…',
  allowEmpty = false,
  emptyLabel = 'Select…',
  autoSelectSingle = false,
  pageSize = 20,
  disabled = false,
  listMaxHeight = 'max-h-64',
  className = '',
}) {
  // Latest callable props live in a ref so the fetch effect stays stable
  // (identical flicker-fix rationale as usePagedList). baseParams is included
  // so `load` never depends on its (inline-object) identity; changes are still
  // picked up through the value-comparison effect keyed on `baseKey`.
  const propsRef = useRef({ fetcher, getLabel, baseParams });
  useEffect(() => {
    propsRef.current = { fetcher, getLabel, baseParams };
  });

  const baseKey = JSON.stringify(baseParams);

  const [options, setOptions] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: pageSize, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [input, setInput] = useState('');
  const [page, setPage] = useState(1);
  const reqIdRef = useRef(0);
  // An explicit choice wins over auto-selection for the rest of the picker's
  // life. Without this, `autoSelectSingle` + `allowEmpty` deadlocks: clearing
  // the value to "" re-triggers the effect and re-selects the only option, so
  // the user can never return to the "all" option.
  const userChoseRef = useRef(false);

  const load = useCallback(async () => {
    const { fetcher: f } = propsRef.current;
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError('');
    try {
      const body = await f({ ...(propsRef.current.baseParams ?? {}), search: search || undefined, page, limit: pageSize });
      if (reqId !== reqIdRef.current) return; // stale — a newer request superseded this one
      setOptions(body?.data || body?.items || []);
      setMeta(body?.meta || { page, limit: pageSize, total: 0, totalPages: 0 });
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setError(err?.message || 'Failed to load options');
      setOptions([]);
      setMeta({ page, limit: pageSize, total: 0, totalPages: 0 });
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, [search, page, pageSize]);

  useEffect(() => {
    load();
  }, [load, baseKey]); // baseKey gives value-based deps; `load` is stable per request shape

  // When the filter context changes, reset to page 1 and clear the search.
  const prevBaseKeyRef = useRef(baseKey);
  useEffect(() => {
    if (prevBaseKeyRef.current !== baseKey) {
      prevBaseKeyRef.current = baseKey;
      setPage(1);
      setSearch('');
      setInput('');
    }
  }, [baseKey]);

  const handleSearch = (term) => {
    setSearch(term);
    setPage(1);
  };

  // One unambiguous option → select it immediately (progress-report filter).
  // Skipped once the user has picked something themselves.
  useEffect(() => {
    if (autoSelectSingle && !userChoseRef.current && !loading && options.length === 1 && value !== options[0].id) {
      onChange(options[0].id, options[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, value, loading]);

  // Every explicit selection (including the `allowEmpty` reset) latches.
  const choose = (id, item) => {
    userChoseRef.current = true;
    onChange(id, item);
  };

  const emptySelected = value === '' || value === undefined || value === null;
  const isSelected = (item) => item && item.id === value;

  return (
    <div className={className}>
      {label && (
        <label htmlFor={name} className="mb-1 block text-xs font-medium text-slate-600">
          {label}
        </label>
      )}
      <SearchBar
        name={name}
        value={input}
        onChange={setInput}
        onSearch={handleSearch}
        placeholder={placeholder}
        loading={loading}
        disabled={disabled}
      />

      <div className={`mt-2 ${listMaxHeight} overflow-y-auto rounded-md border border-slate-200 bg-white`}>
        {allowEmpty && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => choose('', null)}
            className={`block w-full px-3 py-2 text-left text-sm hover:bg-indigo-50 ${
              emptySelected ? 'bg-indigo-100 font-medium text-indigo-900' : 'text-slate-700'
            }`}
          >
            {emptyLabel}
          </button>
        )}

        {error ? (
          <div className="px-3 py-4 text-center text-sm text-red-600">
            <p className="mb-2">{error}</p>
            <button
              type="button"
              onClick={load}
              className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center gap-2 px-3 py-4 text-sm text-slate-500">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
            Loading…
          </div>
        ) : options.length === 0 ? (
          <div className="px-3 py-4 text-center text-sm text-slate-500">No matching options</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {options.map((item, idx) => (
              <li key={item.id ?? idx}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => choose(item.id, item)}
                  className={`block w-full px-3 py-2 text-left text-sm hover:bg-indigo-50 ${
                    isSelected(item) ? 'bg-indigo-100 font-medium text-indigo-900' : 'text-slate-700'
                  }`}
                >
                  {getLabel(item)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!error && !loading && meta.totalPages > 1 && (
        <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
          <span>
            {meta.total} result{meta.total === 1 ? '' : 's'} · page {meta.page} of {meta.totalPages}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}