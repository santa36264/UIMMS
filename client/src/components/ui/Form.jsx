import { cloneElement, isValidElement, useId } from 'react';

/**
 * Accessible form primitives. The label/helper/error wiring previously only
 * available in components/forms/* is consolidated here (the single form module
 * used by pages) without adding a second set of components.
 */
function joinIds(...values) {
  const seen = new Set();
  return values
    .flat()
    .filter(Boolean)
    .filter((value) => !seen.has(value) && seen.add(value))
    .join(' ') || undefined;
}

function baseFieldClass(error, className) {
  return `ui-field ${error ? 'ui-field-error' : ''} ${className}`;
}

export function RequiredIndicator() {
  return (
    <span className="ml-0.5 text-red-500" aria-hidden="true">
      *
    </span>
  );
}

export function FormField({
  label,
  required,
  error,
  hint,
  helperText,
  htmlFor,
  id,
  className = '',
  children,
  ...rest
}) {
  const generatedId = useId();
  const fieldId = htmlFor || id || generatedId;
  const help = hint || helperText;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const describedBy = joinIds(rest['aria-describedby'], help && hintId, error && errorId);

  // Inject accessibility attributes into arbitrary children too (e.g. a raw
  // input passed by a page), while letting explicit child props win.
  const enhancedChild = isValidElement(children) && !children.props?.['data-ui-field-root']
    ? cloneElement(children, {
        id: children.props.id || fieldId,
        'aria-describedby': joinIds(children.props['aria-describedby'], describedBy),
        'aria-invalid': error ? true : children.props['aria-invalid'],
        'aria-required': required ? true : children.props['aria-required'],
      })
    : children;

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {label && (
        <label htmlFor={fieldId} className="text-sm font-medium text-slate-700">
          {label}
          {required && <RequiredIndicator />}
        </label>
      )}
      {help && (
        <p id={hintId} className="-mt-0.5 text-xs leading-relaxed text-slate-500">
          {help}
        </p>
      )}
      {enhancedChild}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

export function Input({
  label,
  required,
  error,
  hint,
  helperText,
  className = '',
  leading,
  trailing,
  id,
  name,
  ...rest
}) {
  const generatedId = useId();
  const fieldId = id || name || `input-${generatedId}`;
  const help = hint || helperText;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const describedBy = joinIds(rest['aria-describedby'], help && hintId, error && errorId);

  const inner = (
    <input
      {...rest}
      id={fieldId}
      name={name}
      aria-describedby={describedBy}
      aria-invalid={error ? 'true' : rest['aria-invalid']}
      aria-required={required ? 'true' : rest['aria-required']}
      className={`${baseFieldClass(error, className)} ${leading ? 'pl-10' : ''} ${trailing ? 'pr-10' : ''}`}
    />
  );

  return (
    <FormField
      label={label}
      required={required}
      error={error}
      hint={help}
      htmlFor={fieldId}
      aria-describedby={describedBy}
    >
      {leading || trailing ? (
        <div className="relative" data-ui-field-root="">
          {leading && (
            <span
              className="pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-center text-slate-400"
              aria-hidden="true"
            >
              {leading}
            </span>
          )}
          {inner}
          {trailing && (
            <span className="absolute inset-y-0 right-0 flex w-10 items-center justify-center">{trailing}</span>
          )}
        </div>
      ) : (
        inner
      )}
    </FormField>
  );
}

export function Textarea({ label, required, error, hint, helperText, rows = 4, className = '', id, name, ...rest }) {
  const generatedId = useId();
  const fieldId = id || name || `textarea-${generatedId}`;
  const help = hint || helperText;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const describedBy = joinIds(rest['aria-describedby'], help && hintId, error && errorId);

  return (
    <FormField label={label} required={required} error={error} hint={help} htmlFor={fieldId} aria-describedby={describedBy}>
      <textarea
        {...rest}
        id={fieldId}
        name={name}
        rows={rows}
        aria-describedby={describedBy}
        aria-invalid={error ? 'true' : rest['aria-invalid']}
        aria-required={required ? 'true' : rest['aria-required']}
        className={`${baseFieldClass(error, className)} resize-y`}
      />
    </FormField>
  );
}

export function Select({ label, required, error, hint, helperText, children, className = '', id, name, ...rest }) {
  const generatedId = useId();
  const fieldId = id || name || `select-${generatedId}`;
  const help = hint || helperText;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const describedBy = joinIds(rest['aria-describedby'], help && hintId, error && errorId);

  return (
    <FormField label={label} required={required} error={error} hint={help} htmlFor={fieldId} aria-describedby={describedBy}>
      <select
        {...rest}
        id={fieldId}
        name={name}
        aria-describedby={describedBy}
        aria-invalid={error ? 'true' : rest['aria-invalid']}
        aria-required={required ? 'true' : rest['aria-required']}
        className={baseFieldClass(error, className)}
      >
        {children}
      </select>
    </FormField>
  );
}

export function Checkbox({ label, error, hint, helperText, className = '', id, name, ...rest }) {
  const generatedId = useId();
  const fieldId = id || name || `checkbox-${generatedId}`;
  const help = hint || helperText;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const describedBy = joinIds(rest['aria-describedby'], help && hintId, error && errorId);

  return (
    <div className={className}>
      <label htmlFor={fieldId} className="flex items-start gap-2 text-sm text-slate-700">
        <input
          {...rest}
          id={fieldId}
          name={name}
          type="checkbox"
          aria-describedby={describedBy}
          aria-invalid={error ? 'true' : rest['aria-invalid']}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-brand-700 ui-focus"
        />
        {label && <span className="min-w-0">{label}</span>}
      </label>
      {help && <p id={hintId} className="mt-1 text-xs text-slate-500">{help}</p>}
      {error && <p id={errorId} role="alert" className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

export function FormSection({ title, subtitle, children, className = '', ...rest }) {
  return (
    <fieldset className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`} {...rest}>
      {(title || subtitle) && (
        <div className="mb-4 border-b border-slate-100 pb-3">
          {title && <legend className="text-sm font-semibold text-slate-800">{title}</legend>}
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
      )}
      <div className="grid gap-3">{children}</div>
    </fieldset>
  );
}
