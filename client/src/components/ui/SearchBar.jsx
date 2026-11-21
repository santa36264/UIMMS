import { useEffect, useId, useRef } from 'react';
import { XIcon } from '../icons';

/**
 * Debounced search input. The debounce/fetcher contract is unchanged; this
 * revision adds stable ids, ARIA state and composable keyboard handling.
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
  id,
  clearLabel = 'Clear search',
  onKeyDown,
  ...rest
}) {
  const timerRef = useRef(null);
  const generatedId = useId();
  const inputId = id || name || `search-${generatedId}`;

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const scheduleSearch = (nextValue) => {
    clearTimeout(timerRef.current);
    if (!onSearch) return;
    if (nextValue === value && nextValue !== undefined && !nextValue) return;
    timerRef.current = setTimeout(() => onSearch(nextValue), debounceMs);
  };

  const handleChange = (event) => {
    const nextValue = event.target.value;
    onChange?.(nextValue);
    scheduleSearch(nextValue);
  };

  const handleClear = () => {
    clearTimeout(timerRef.current);
    onChange?.('');
    onSearch?.('');
  };

  const handleKeyDown = (event) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (event.key === 'Enter') {
      clearTimeout(timerRef.current);
      onSearch?.(event.target.value);
      onChange?.(event.target.value);
    }
  };

  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="mb-1 block text-xs font-medium text-slate-600">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          {...rest}
          id={inputId}
          name={name}
          type="search"
          value={value ?? ''}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          aria-label={rest['aria-label'] || label || placeholder}
          aria-busy={loading || undefined}
          className="ui-field h-9 py-1.5 pr-9 disabled:cursor-not-allowed disabled:bg-slate-100"
        />
        {(loading || (value && value.length > 0)) && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-2.5">
            {loading ? (
              <span
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-300 border-t-brand-600"
                data-testid="search-loading"
                aria-hidden="true"
              />
            ) : (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 ui-focus"
                aria-label={clearLabel}
              >
                <XIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
