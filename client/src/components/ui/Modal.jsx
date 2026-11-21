import { useId, useRef } from 'react';
import { XIcon } from '../icons';
import { useDialogA11y } from './useDialogA11y';

const sizes = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
};

export default function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  className = '',
  bodyClassName = '',
  footerClassName = '',
  closeOnBackdrop = true,
  closeOnEscape = true,
  showCloseButton = true,
  closeLabel = 'Close dialog',
  initialFocusRef,
  ariaLabel,
  ariaLabelledBy,
  describedBy,
  titleId: titleIdProp,
  ...rest
}) {
  const generatedId = useId();
  const titleId = titleIdProp || `modal-title-${generatedId}`;
  const dialogRef = useRef(null);

  useDialogA11y({
    open,
    onClose,
    dialogRef,
    initialFocusRef,
    closeOnEscape,
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-[2px] sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : ariaLabelledBy}
        aria-label={!title && !ariaLabelledBy ? ariaLabel || 'Dialog' : undefined}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={`relative flex max-h-[calc(100vh-1.5rem)] w-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lift sm:max-h-[calc(100vh-3rem)] ${sizes[size] || sizes.md} ${className}`}
        {...rest}
      >
        {(title || showCloseButton) && (
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
            <div className="min-w-0">
              {title && (
                <h2 id={titleId} className="text-base font-semibold text-slate-900">
                  {title}
                </h2>
              )}
            </div>
            {showCloseButton && (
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
        <div className={`min-h-0 flex-1 overflow-y-auto px-5 py-4 ${bodyClassName}`}>{children}</div>
        {footer && (
          <div className={`shrink-0 border-t border-slate-100 bg-slate-50/60 px-5 py-3 ${footerClassName}`}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
