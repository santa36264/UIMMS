import { useId, useRef } from 'react';

/**
 * Accessible tab list. Supports both `active`/`onChange` and the legacy
 * `activeTab`/`onTabChange` call site without any page changes.
 */
export default function Tabs({
  tabs = [],
  active,
  onChange,
  activeTab,
  onTabChange,
  className = '',
  ariaLabel = 'Sections',
  ...rest
}) {
  const generatedId = useId();
  const buttonsRef = useRef({});
  const items = tabs.map((tab) => (typeof tab === 'string' ? { key: tab, label: tab } : tab));
  const selected = active ?? activeTab ?? items[0]?.key;
  const notify = onChange || onTabChange;

  const select = (tab) => {
    if (!tab || tab.disabled) return;
    notify?.(tab.key);
    buttonsRef.current[tab.key]?.focus();
  };

  const handleKeyDown = (event, index) => {
    const enabled = items.map((tab, i) => ({ tab, i })).filter(({ tab }) => !tab.disabled);
    if (enabled.length === 0) return;
    const current = enabled.findIndex(({ tab }) => tab.key === items[index]?.key);
    let next = current;
    if (event.key === 'ArrowRight') next = (current + 1) % enabled.length;
    else if (event.key === 'ArrowLeft') next = (current - 1 + enabled.length) % enabled.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = enabled.length - 1;
    else return;
    event.preventDefault();
    select(enabled[next].tab);
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 ${className}`}
      {...rest}
    >
      {items.map((tab, index) => {
        const isSelected = selected === tab.key;
        return (
          <button
            key={tab.key ?? index}
            ref={(node) => {
              if (tab.key != null) buttonsRef.current[tab.key] = node;
            }}
            type="button"
            role="tab"
            id={`${generatedId}-tab-${index}`}
            aria-selected={isSelected}
            aria-controls={tab.panelId || `${generatedId}-panel-${index}`}
            tabIndex={isSelected ? 0 : -1}
            disabled={tab.disabled || undefined}
            onClick={() => select(tab)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ui-focus disabled:cursor-not-allowed disabled:opacity-50 ${
              isSelected
                ? 'border-brand-700 text-brand-700'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
