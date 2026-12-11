import { Link } from 'react-router-dom';
import BrandSeal from './BrandSeal';
import { BRAND, brandOrgLine } from '../../config/brand';

/**
 * Branded two-panel shell for the unauthenticated public pages.
 *
 * Desktop splits into a deep-blue brand panel and a light form column; on
 * small screens it collapses to a compact brand header above the card.
 * Both LoginPage and the standalone support-letter verification page render
 * their own content into the light column, so the shell owns all chrome and
 * neither page can nest a second full-screen background.
 */
export default function BrandShell({ children, wide = false, showSignInLink = true }) {
  return (
    <div className="min-h-screen bg-brand-950 lg:grid lg:grid-cols-[1fr_1.1fr]">
      {/* Brand panel */}
      <aside aria-label="About UIMMS" className="relative overflow-hidden bg-brand-900 px-6 py-8 text-white sm:px-10 lg:flex lg:flex-col lg:justify-between lg:px-14 lg:py-12">
        {/* Decorative seal watermark + gold rule */}
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/[0.04]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-20 h-72 w-72 rounded-full bg-gold-400/10"
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-4">
          <BrandSeal size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight">
              {BRAND.universityName}
            </p>
            <p className="truncate text-xs text-brand-200">{BRAND.collegeName}</p>
          </div>
        </div>

        <div className="relative mt-8 hidden lg:mt-0 lg:block">
          <div className="h-px w-16 bg-gold-400/70" aria-hidden="true" />
          <h2 className="mt-6 text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
            {BRAND.systemName}
          </h2>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-brand-100/90">
            {BRAND.systemFullName} — one secure place to request placements, issue
            support letters, and monitor internship progress from enrolment to
            clearance.
          </p>

          <ul className="mt-8 space-y-3 text-sm text-brand-100/80">
            {[
              'Placement requests and approvals',
              'Verified support letters with QR validation',
              'Logbooks, reports and supervisor sign-off',
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <svg
                  className="mt-0.5 h-4 w-4 shrink-0 text-gold-300"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative mt-8 hidden text-xs text-brand-300/80 lg:block">
          {brandOrgLine}
        </p>
      </aside>

      {/* Content column */}
      <main className="flex items-center justify-center bg-slate-50 px-4 py-10 sm:px-8 lg:px-12">
        <div
          className={`w-full animate-fade-rise ${wide ? 'max-w-xl' : 'max-w-md'}`}
        >
          {children}

          <p className="mt-8 text-center text-xs text-slate-400">
            {BRAND.universityName}
            {BRAND.collegeName ? ` · ${BRAND.collegeName}` : ''} &middot; {BRAND.systemShortName}
          </p>
          {showSignInLink && (
            <p className="mt-2 text-center text-xs">
              <Link
                to="/login"
                className="rounded font-medium text-brand-700 hover:text-brand-800 hover:underline ui-focus"
              >
                Back to sign in
              </Link>
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
