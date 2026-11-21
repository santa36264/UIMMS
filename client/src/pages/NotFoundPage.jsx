import { Link } from 'react-router-dom';
import BrandSeal from '../components/brand/BrandSeal';
import { BRAND } from '../config/brand';

/**
 * 404 page.
 */
export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md text-center">
        <div className="flex justify-center">
          <BrandSeal size="lg" />
        </div>
        <p className="mt-6 text-6xl font-bold tracking-tight text-brand-200" aria-hidden="true">
          404
        </p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          The page you are looking for does not exist or may have moved.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-brand-700 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-800 ui-focus"
          >
            Go to home
          </Link>
          <Link
            to="/verify"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:border-brand-300 hover:bg-slate-50 ui-focus"
          >
            Verify a support letter
          </Link>
        </div>
        <p className="mt-8 text-xs text-slate-400">
          {BRAND.universityName}
          {BRAND.collegeName ? ` · ${BRAND.collegeName}` : ''} &middot; {BRAND.systemShortName}
        </p>
      </div>
    </main>
  );
}
