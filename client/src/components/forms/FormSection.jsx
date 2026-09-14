/**
 * FormSection — groups related FormFields under a titled card section
 * (components.md §8).
 *
 * Usage:
 *   <FormSection title="Contact information" subtitle="Optional details.">
 *     <FormField …>…</FormField>
 *     <FormField …>…</FormField>
 *   </FormSection>
 */
export default function FormSection({ title, subtitle, children, className = '' }) {
  return (
    <fieldset
      className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}
    >
      {(title || subtitle) && (
        <div className="mb-4 border-b border-slate-100 pb-3">
          {title && (
            <legend className="text-sm font-semibold text-slate-800">{title}</legend>
          )}
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
      )}

      <div className="grid gap-3">
        {children}
      </div>
    </fieldset>
  );
}
