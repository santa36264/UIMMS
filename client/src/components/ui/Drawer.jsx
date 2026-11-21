import { useEffect, useId, useRef, useState } from 'react';
import { XIcon } from '../icons';
import { useDialogA11y } from './useDialogA11y';

export default function Drawer({
  open,
  onClose,
  children,
  side = 'left',
  title,
  footer,
  className = '',
  bodyClassName = '',
  widthClassName = 'w-full sm:w-80',
  closeOnBackdrop = true,
  closeOnEscape = true,
  showCloseButton,
  closeLabel = 'Close panel',
  initialFocusRef,
  ariaLabel,
  titleId: titleIdProp,
  ...rest
}) {
  const generatedId = useId();
  const titleId = titleIdProp || `drawer-title-${generatedId}`;
  const dialogRef = useRef(null);
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const withClose = showCloseButton ?? Boolean(title);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }
    setVisible(false);
    const timer = setTimeout(() => setMounted(false), 220);
    return () => clearTimeout(timer);
  }, [open]);

  // `mounted` lags `open` by one render so the exit animation can finish.
  // Tie dialog behaviour to the mounted DOM node, not just the prop, otherwise
  // the first open has no panel to focus/trap.
  useDialogA11y({ open: open && mounted, onClose, dialogRef, initialFocusRef, closeOnEscape });

  if (!mounted) return null;

  const panelPosition = side === 'right'
    ? `right-0 ${visible ? 'translate-x-0' : 'translate-x-full'}`
    : `left-0 ${visible ? 'translate-x-0' : '-translate-x-full'}`;

  return (
    <div className="fixed inset-0 z-50">
      <div
        className={`absolute inset-0 bg-slate-950/60 transition-opacity duration-200 ${
          visible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={() => {
          if (closeOnBackdrop) onClose?.();
        }}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={!title ? ariaLabel || 'Panel' : undefined}
        tabIndex={-1}
        className={`absolute top-0 flex h-full max-h-full flex-col bg-white shadow-lift transition-transform duration-200 ease-out ${widthClassName} ${panelPosition} ${className}`}
        {...rest}
      >
        {(title || withClose) && (
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="min-w-0">
              {title && (
                <h2 id={titleId} className="text-base font-semibold text-slate-900">
                  {title}
                </h2>
              )}
            </div>
            {withClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="-mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 ui-focus"
              >
                <XIcon className="h-5 w-5" />
              </button>
            )}
          </div>
        )}
        <div className={`min-h-0 flex-1 overflow-y-auto ${bodyClassName}`}>{children}</div>
        {footer && <div className="shrink-0 border-t border-slate-100 bg-slate-50/60 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}
