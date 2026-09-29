function baseFieldClass(error) {
  return `block w-full rounded-md border bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 ${
    error
      ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
      : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
  }`;
}

export function FormField({ label, required, error, hint, children }) {
  return (
    <div>
      {label && (
        <label className="mb-1 block text-sm font-medium text-slate-700">
          {label}
          {required && <span className="text-red-500" aria-hidden="true"> *</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && (
        <p className="mt-1 text-xs font-medium text-red-600" role="alert">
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
  className = '',
  leading,
  trailing,
  ...rest
}) {
  // `leading` / `trailing` are opt-in adornments; without them the markup and
  // classes are identical to before, so existing usages are unaffected.
  const inner = (
    <input
      className={`${baseFieldClass(error)} ${leading ? 'pl-10' : ''} ${trailing ? 'pr-10' : ''} ${className}`}
      {...rest}
    />
  );

  return (
    <FormField label={label} required={required} error={error} hint={hint}>
      {leading || trailing ? (
        <div className="relative">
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
            <span className="absolute inset-y-0 right-0 flex w-10 items-center justify-center">
              {trailing}
            </span>
          )}
        </div>
      ) : (
        inner
      )}
    </FormField>
  );
}

export function Textarea({ label, required, error, hint, rows = 4, className = '', ...rest }) {
  return (
    <FormField label={label} required={required} error={error} hint={hint}>
      <textarea
        rows={rows}
        className={`${baseFieldClass(error)} ${className}`}
        {...rest}
      />
    </FormField>
  );
}

export function Select({ label, required, error, hint, children, className = '', ...rest }) {
  return (
    <FormField label={label} required={required} error={error} hint={hint}>
      <select className={`${baseFieldClass(error)} ${className}`} {...rest}>
        {children}
      </select>
    </FormField>
  );
}

export function Checkbox({ label, error, className = '', ...rest }) {
  return (
    <label
      className={`flex items-center gap-2 text-sm text-slate-700 ${className}`}
    >
      <input
        type="checkbox"
        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        {...rest}
      />
      {label}
    </label>
  );
}