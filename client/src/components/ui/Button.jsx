import { forwardRef } from 'react';

/**
 * Shared button. One focus treatment, one height scale and a brand-led primary
 * action. Existing variant names are preserved as aliases where useful.
 */
const Button = forwardRef(function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  disabled,
  type = 'button',
  ...rest
}, ref) {
  const base = [
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium',
    'transition-colors duration-150 ui-focus',
    'disabled:cursor-not-allowed disabled:opacity-60',
  ].join(' ');

  const sizes = {
    xs: 'h-7 px-2.5 text-xs',
    sm: 'h-8 px-3 text-xs',
    md: 'h-9 px-4 text-sm',
    lg: 'h-11 px-5 text-base',
  };

  const variants = {
    primary: 'bg-brand-700 text-white shadow-sm hover:bg-brand-800 active:bg-brand-900',
    brand: 'bg-brand-700 text-white shadow-sm hover:bg-brand-800 active:bg-brand-900',
    secondary: 'border border-slate-300 bg-white text-slate-700 shadow-sm hover:border-brand-300 hover:bg-slate-50',
    outline: 'border border-brand-300 bg-transparent text-brand-700 hover:bg-brand-50',
    danger: 'bg-red-600 text-white shadow-sm hover:bg-red-700 active:bg-red-800',
    ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
    success: 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 active:bg-emerald-800',
    link: 'text-brand-700 underline-offset-4 hover:underline',
  };

  const isBusy = Boolean(loading);

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isBusy}
      aria-busy={isBusy || undefined}
      className={`${base} ${sizes[size] || sizes.md} ${variants[variant] || variants.primary} ${className}`}
      {...rest}
    >
      {isBusy && (
        <span
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
});

export default Button;
