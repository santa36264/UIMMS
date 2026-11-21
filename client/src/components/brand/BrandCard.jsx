/**
 * White card used inside BrandShell for the public page forms.
 */
export default function BrandCard({ children, className = '' }) {
  return (
    <div className={`relative overflow-hidden rounded-2xl border border-brand-100 bg-white p-6 shadow-lift sm:p-8 ${className}`}>
      <span
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-800 via-brand-500 to-gold-400"
        aria-hidden="true"
      />
      {children}
    </div>
  );
}
