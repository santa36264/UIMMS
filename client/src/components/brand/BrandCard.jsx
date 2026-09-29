/**
 * White card used inside BrandShell for the public page forms.
 */
export default function BrandCard({ children, className = '' }) {
  return (
    <div
      className={`rounded-2xl border border-slate-200/80 bg-white p-6 shadow-lift sm:p-8 ${className}`}
    >
      {children}
    </div>
  );
}
