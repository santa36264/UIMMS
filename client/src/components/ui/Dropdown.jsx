import { cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import { ChevronDownIcon } from '../icons';

/**
 * Menu dropdown. The public API (`trigger`, `align`, `width`, `DropdownItem`)
 * is unchanged; the trigger element is enhanced with menu ARIA and keyboard
 * behaviour without requiring page changes.
 */
export default function Dropdown({ trigger, children, align = 'right', width = 'w-56', menuClassName = '' }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);
  const menuId = `dropdown-${useId()}`;

  useEffect(() => {
    const onPointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false);
    };
    const onFocusIn = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, []);

  const focusTrigger = () => {
    const node = triggerRef.current || containerRef.current?.querySelector('button, [href], [tabindex]');
    if (node && typeof node.focus === 'function') node.focus();
  };

  const focusMenuItem = (index) => {
    const items = Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || []);
    if (items.length === 0) return;
    const next = ((index % items.length) + items.length) % items.length;
    items[next]?.focus();
  };

  const handleTriggerKeyDown = (event) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
      focusTrigger();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        requestAnimationFrame(() => focusMenuItem(event.key === 'ArrowUp' ? -1 : 0));
      } else {
        focusMenuItem(event.key === 'ArrowUp' ? -1 : 0);
      }
    }
  };

  const handleMenuKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      focusTrigger();
      return;
    }
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || []);
    if (items.length === 0) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement);
    if (event.key === 'Home') items[0].focus();
    else if (event.key === 'End') items[items.length - 1].focus();
    else focusMenuItem(current + (event.key === 'ArrowDown' ? 1 : -1));
  };

  const sharedTriggerProps = {
    'aria-haspopup': 'menu',
    'aria-expanded': open,
    'aria-controls': open ? menuId : undefined,
    onClick: (event) => {
      trigger?.props?.onClick?.(event);
      if (!event.defaultPrevented) setOpen((value) => !value);
    },
    onKeyDown: (event) => {
      trigger?.props?.onKeyDown?.(event);
      if (!event.defaultPrevented) handleTriggerKeyDown(event);
    },
  };

  let triggerElement;
  if (isValidElement(trigger)) {
    const isDomElement = typeof trigger.type === 'string';
    triggerElement = cloneElement(trigger, {
      ...sharedTriggerProps,
      ...(isDomElement
        ? {
            ref: (node) => {
              triggerRef.current = node;
              const originalRef = trigger.ref;
              if (typeof originalRef === 'function') originalRef(node);
              else if (originalRef && typeof originalRef === 'object') originalRef.current = node;
            },
          }
        : {}),
    });
  } else {
    triggerElement = (
      <button type="button" ref={triggerRef} {...sharedTriggerProps}>
        {trigger}
        <ChevronDownIcon className="ml-1 h-3.5 w-3.5" />
      </button>
    );
  }

  return (
    <div className="relative" ref={containerRef}>
      {triggerElement}
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          onKeyDown={handleMenuKeyDown}
          onClick={() => setOpen(false)}
          className={`absolute z-40 mt-2 ${align === 'left' ? 'left-0' : 'right-0'} ${width} overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lift ${menuClassName}`}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export function DropdownItem({ children, onClick, danger, disabled = false, className = '', ...rest }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      tabIndex={-1}
      onClick={onClick}
      className={`block w-full px-4 py-2 text-left text-sm transition-colors hover:bg-slate-50 focus:bg-brand-50 focus:text-brand-800 ui-focus disabled:cursor-not-allowed disabled:opacity-50 ${
        danger ? 'text-red-600' : 'text-slate-700'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
