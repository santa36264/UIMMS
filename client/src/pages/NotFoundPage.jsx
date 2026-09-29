import { Link } from 'react-router-dom';
import BrandSeal from '../components/brand/BrandSeal';
import Button from '../components/ui/Button';
import { BRAND } from '../config/brand';

/**
 * 404 page.
 */
export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md text-center">
        <div className="flex justify-center">
          <BrandSeal size="lg" />
        </div>
        <p className="mt-6 text-6xl font-bold tracking-tight text-brand-200">404</p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          The page you are looking for does not exist or may have moved.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link to="/">
            <Button variant="brand">Go to home</Button>
          </Link>
          <Link to="/verify">
            <Button variant="secondary">Verify a support letter</Button>
          </Link>
        </div>
        <p className="mt-8 text-xs text-slate-400">
          {BRAND.universityName}
          {BRAND.collegeName ? ` · ${BRAND.collegeName}` : ''} &middot; {BRAND.systemShortName}
        </p>
      </div>
    </div>
  );
}
