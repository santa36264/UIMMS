/**
 * FormField — label + input + inline error composition (ADR-FE-09, components.md §8).
 *
 * Wraps any input child and provides:
 *  - visible <label> with htmlFor wired to the child id
 *  - required indicator (*)
 *  - aria-describedby linking the error paragraph
 *  - consistent spacing and error styling
 *
 * Usage:
 *   <FormField label="Email" required error={errors.email} htmlFor="email">
 *     <Input id="email" type="email" … />
 *   </FormField>
 */
export default function FormField({ label, htmlFor, required, error, hint, children, className = '' }) {
  const errorId = htmlFor ? `${htmlFor}-error` : undefined;
  const hintId  = htmlFor ? `${htmlFor}-hint`  : undefined;

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="text-sm font-medium text-slate-700"
        >
          {label}
          {required && (
            <span className="ml-0.5 text-red-500" aria-hidden="true"> *</span>
          )}
        </label>
      )}

      {hint && (
        <p id={hintId} className="text-xs text-slate-500 -mt-0.5">{hint}</p>
      )}

      {/* Inject aria-describedby onto the child when there is an error */}
      {error
        ? <div aria-describedby={errorId}>{children}</div>
        : children}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium text-red-600"
        >
          {error}
        </p>
      )}
    </div>
  );
}
