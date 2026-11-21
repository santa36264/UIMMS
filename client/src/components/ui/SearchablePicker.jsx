import { useCallback, useEffect, useId, useRef, useState } from 'react';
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
 * `baseKey = JSON.stringify(baseParams)`. A request-id ref drops stale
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
  hint,
}) {
  const generatedId = useId();
  const inputId = name || `picker-${generatedId}`;
  const listId = `picker-list-${generatedId}`;
  const hintId = `picker-hint-${generatedId}`;

  // Latest callable props live in a ref so the fetch effect stays stable
  // (identical flicker-fix rationale as usePagedList).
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
  const [activeIndex, setActiveIndex] = useState(-1);
  const reqIdRef = useRef(0);
  const optionRefs = useRef([]);
  // An explicit choice wins over auto-selection for the rest of the picker's
  // life (autoSelectSingle + allowEmpty otherwise deadlocks).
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
  }, [load, baseKey]);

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

  // One unambiguous option → select it immediately (progress-report filter).
  useEffect(() => {
    if (autoSelectSingle && !userChoseRef.current && !loading && options.length === 1 && value !== options[0].id) {
      onChange(options[0].id, options[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, value, loading]);

  const handleSearch = (term) => {
    setSearch(term);
    setPage(1);
    setActiveIndex(-1);
  };

  const emptySelected = value === '' || value === undefined || value === null;
  const isSelected = (item) => item && item.id === value;

  // Every explicit selection (including the `allowEmpty` reset) latches.
  const choose = (id, item) => {
    userChoseRef.current = true;
    setActiveIndex(-1);
    onChange(id, item);
  };

  const optionItems = [
    ...(allowEmpty ? [{ key: '__empty__', id: '', item: null, label: emptyLabel, selected: emptySelected }] : []),
    ...options.map((item, index) => ({
      key: item?.id ?? `option-${index}`,
      id: item?.id,
      item,
      label: getLabel ? getLabel(item) : item?.name ?? String(item),
      selected: isSelected(item),
    })),
  ];

  useEffect(() => {
    optionRefs.current = optionRefs.current.slice(0, optionItems.length);
    setActiveIndex(-1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.length, allowEmpty, page]);

  const focusOption = (index) => {
    if (optionItems.length === 0) return;
    const next = ((index % optionItems.length) + optionItems.length) % optionItems.length;
    setActiveIndex(next);
    optionRefs.current[next]?.focus();
  };

  const handleInputKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      focusOption(event.key === 'ArrowDown' ? (activeIndex < 0 ? 0 : activeIndex + 1) : (activeIndex < 0 ? -1 : activeIndex - 1));
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      focusOption(event.key === 'Home' ? 0 : optionItems.length - 1);
    } else if (event.key === 'Escape') {
      setActiveIndex(-1);
      event.currentTarget?.focus?.();
    } else if (event.key === 'Enter' && activeIndex >= 0 && optionItems[activeIndex]) {
      const selected = optionItems[activeIndex];
      event.preventDefault();
      choose(selected.id, selected.item);
    }
  };

  const searchHint = hint || 'Use arrow keys to move through results, Enter to select.';

  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="mb-1 block text-xs font-medium text-slate-600">
          {label}
        </label>
      )}
      <p id={hintId} className="sr-only">{searchHint}</p>
      <SearchBar
        id={inputId}
        name={name}
        value={input}
        onChange={setInput}
        onSearch={handleSearch}
        onKeyDown={handleInputKeyDown}
        placeholder={placeholder}
        loading={loading}
        disabled={disabled}
        role="combobox"
        aria-label={label || placeholder}
        aria-expanded="true"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
        aria-describedby={hintId}
      />

      <div
        id={listId}
        role="listbox"
        aria-label={label || placeholder}
        className={`mt-2 ${listMaxHeight} overflow-y-auto rounded-xl border border-slate-200 bg-white`}
      >
        {error ? (
          <div className="px-3 py-4 text-center text-sm text-red-600" role="alert">
            <p className="mb-2">{error}</p>
            <button
              type="button"
              onClick={load}
              className="inline-flex h-8 items-center rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 ui-focus"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center gap-2 px-3 py-4 text-sm text-slate-500" role="status">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-300 border-t-brand-600" aria-hidden="true" />
            Loading…
          </div>
        ) : optionItems.length === 0 ? (
          <p className="px-3 py-4 text-center text-sm text-slate-500" role="status">No matching options</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {optionItems.map((option, index) => (
              <li key={option.key} role="presentation">
                <button
                  ref={(node) => { optionRefs.current[index] = node; }}
                  id={`${listId}-option-${index}`}
                  type="button"
                  role="option"
                  aria-selected={option.selected}
                  tabIndex={-1}
                  disabled={disabled}
                  onFocus={() => setActiveIndex(index)}
                  onClick={() => choose(option.id, option.item)}
                  className={`block w-full px-3 py-2 text-left text-sm transition-colors hover:bg-brand-50 focus:bg-brand-50 ui-focus disabled:cursor-not-allowed disabled:opacity-50 ${
                    option.selected ? 'bg-brand-50 font-medium text-brand-900' : 'text-slate-700'
                  }`}
                >
                  {option.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!error && !loading && meta.totalPages > 1 && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span className="tabular-nums">
            {meta.total} result{meta.total === 1 ? '' : 's'} · page {meta.page} of {meta.totalPages}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous results page"
              className="inline-flex h-8 items-center rounded-lg border border-slate-300 px-2 text-xs font-medium transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 ui-focus"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              aria-label="Next results page"
              className="inline-flex h-8 items-center rounded-lg border border-slate-300 px-2 text-xs font-medium transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 ui-focus"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
