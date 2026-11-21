import { useEffect, useRef } from 'react';

/**
 * Shared a11y behaviour for Modal and Drawer:
 *  - modal stack so only the topmost layer reacts to Escape / Tab
 *  - focus trap + initial focus + focus restore
 *  - body scroll lock with nesting-safe cleanup
 */
const dialogStack = [];
let scrollLockCount = 0;
let previousOverflow = '';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function getFocusableElements(root) {
  if (!root) return [];
  return Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      !element.hasAttribute('disabled') &&
      element.getAttribute('aria-hidden') !== 'true' &&
      (element.offsetWidth > 0 || element.offsetHeight > 0 || element.getClientRects().length > 0),
  );
}

export function useDialogA11y({
  open,
  onClose,
  dialogRef,
  initialFocusRef,
  closeOnEscape = true,
  restoreFocus = true,
}) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open || !dialogRef.current) return undefined;

    const dialog = dialogRef.current;
    const token = Symbol('uimms-dialog');
    dialogStack.push(token);
    const isTop = () => dialogStack[dialogStack.length - 1] === token;
    const previouslyFocused = document.activeElement;

    if (scrollLockCount === 0) previousOverflow = document.body.style.overflow;
    scrollLockCount += 1;
    document.body.style.overflow = 'hidden';

    const frame = requestAnimationFrame(() => {
      const first = getFocusableElements(dialog)[0];
      const target = initialFocusRef?.current || first || dialog;
      if (target && typeof target.focus === 'function') target.focus();
    });

    const handleKeyDown = (event) => {
      if (!isTop()) return;
      if (event.key === 'Escape' && closeOnEscape) {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = getFocusableElements(dialog);
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    const handleFocusIn = (event) => {
      if (!isTop() || dialog.contains(event.target)) return;
      const target = getFocusableElements(dialog)[0] || dialog;
      if (target && target !== event.target && typeof target.focus === 'function') target.focus();
    };

    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('focusin', handleFocusIn);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('focusin', handleFocusIn);

      const index = dialogStack.lastIndexOf(token);
      if (index >= 0) dialogStack.splice(index, 1);
      scrollLockCount = Math.max(0, scrollLockCount - 1);
      if (scrollLockCount === 0) document.body.style.overflow = previousOverflow;

      if (restoreFocus && previouslyFocused && document.contains(previouslyFocused)) {
        requestAnimationFrame(() => {
          if (dialogStack.length === 0 && typeof previouslyFocused.focus === 'function') {
            previouslyFocused.focus();
          }
        });
      }
    };
  }, [open, dialogRef, initialFocusRef, closeOnEscape, restoreFocus]);
}
