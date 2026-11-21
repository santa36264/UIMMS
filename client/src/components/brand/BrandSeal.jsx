import { useState } from 'react';
import { BRAND } from '../../config/brand';

const SIZES = {
  xs: 'h-9 w-9 p-1',
  sm: 'h-11 w-11 p-1.5',
  md: 'h-16 w-16 p-2',
  lg: 'h-24 w-24 p-2.5',
  xl: 'h-32 w-32 p-3',
};

// The plate has a fixed height plus padding, so `h-full` resolves against the
// content box and the seal scales to fill it at any size.
const TEXT_SIZE = {
  xs: 'text-[9px]',
  sm: 'text-[11px]',
  md: 'text-sm',
  lg: 'text-xl',
  xl: 'text-2xl',
};

/**
 * The university seal on a white plate.
 *
 * The logo has a transparent background, so it is always mounted on white to
 * stay legible against both the light card and the deep-blue brand panel.
 * If the asset ever fails to load we fall back to a monogram rather than
 * showing a broken image.
 */
export default function BrandSeal({ size = 'md', className = '' }) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      role="img"
      aria-label={`${BRAND.universityName} seal`}
      className={`shrink-0 rounded-full bg-white shadow-lift ring-1 ring-black/5 ${SIZES[size]} ${className}`}
    >
      {failed ? (
        <div
          className={`flex h-full w-full items-center justify-center font-bold text-brand-700 ${TEXT_SIZE[size]}`}
          aria-hidden="true"
        >
          WU
        </div>
      ) : (
        <img
          src={BRAND.logo}
          alt=""
          width="128"
          height="128"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      )}
    </div>
  );
}
