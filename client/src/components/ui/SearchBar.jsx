import { useEffect, useRef } from 'react';

/**
 * Debounced search input (Master Fixation, §25):
 *  - 300ms debounce before the (optional) onSearch callback fires
 *  - clear button when there is text
 *  - loading indicator while a search is in flight
 *  - optional label and keyboard submit (Enter triggers immediately)
 */
export default function SearchBar({
  label,
  value,
  onChange,
  onSearch,
  placeholder = 'Search…',
  debounceMs = 300,
  loading = false,
  className = '',
  disabled = false,
  name,
  ...rest
}) {
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const scheduleSearch = (nextValue) => {
    clearTimeout(timerRef.current);
    if (!onSearch) return;
    if (nextValue === value && nextValue !== undefined && !nextValue) return;
    timerRef.current = setTimeout(() => onSearch(nextValue), debounceMs);
  };

  const handleChange = (event) => {
    const nextValue = event.target.value;
    if (onChange) onChange(nextValue);
    scheduleSearch(nextValue);
  };

  const handleClear = () => {
    clearTimeout(timerRef.current);
    if (onChange) onChange('');
    if (onSearch) onSearch('');
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter') {
      clearTimeout(timerRef.current);
      if (onSearch) onSearch(event.target.value);
      if (onChange) onChange(event.target.value);
    }
  };

  return (
    <div className={className}>
      {label && (
        <label htmlFor={name} className="mb-1 block text-xs font-medium text-slate-600">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={name}
          name={name}
          type="search"
          value={value ?? ''}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          {...rest}
          className="w-full rounded-md border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 placeholder-slate-400 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-100"
          aria-label={label || placeholder}
        />
        {(loading || (value && value.length > 0)) && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-2.5">
            {loading ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" data-testid="search-loading" />
            ) : (
              <button
                type="button"
                onClick={handleClear}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                aria-label="Clear search"
              >
                <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                </svg>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}