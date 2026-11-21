import { useEffect, useRef } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { NavItemsForRoles, ROLE_LABELS } from '../../config/nav.jsx';
import { useAuthStore } from '../../stores/authStore';
import BrandSeal from '../brand/BrandSeal';
import { BRAND } from '../../config/brand';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Primary navigation rail. On small screens it becomes a modal drawer:
 * Escape closes it, Tab is trapped inside it, and page scrolling is locked
 * until it is dismissed.
 */
export default function Sidebar({ open, onClose }) {
  const roles = useAuthStore((s) => s.user?.roles || []);
  const activeRole = useAuthStore((s) => s.activeRole) || roles[0] || null;
  const groups = NavItemsForRoles(activeRole ? [activeRole] : roles);
  const asideRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused = document.activeElement;
    const focusable = () =>
      Array.from(asideRef.current?.querySelectorAll(FOCUSABLE) || []).filter(
        (element) => element.getClientRects().length > 0
      );

    // Move focus into the drawer so keyboard users are not left behind the
    // backdrop.
    focusable()[0]?.focus();

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;

      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;

      if (event.shiftKey && (current === first || !asideRef.current?.contains(current))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (current === last || !asideRef.current?.contains(current))) {
        event.preventDefault();
        first.focus();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [open, onClose]);

  const closeAfterNavigate = () => {
    if (open) onClose();
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-[1px] md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        id="app-sidebar"
        ref={asideRef}
        role={open ? 'dialog' : undefined}
        aria-modal={open ? 'true' : undefined}
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] transform flex-col border-r border-slate-200 bg-white shadow-xl transition-transform duration-200 ease-out md:relative md:w-64 md:translate-x-0 md:flex-shrink-0 md:shadow-none ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-brand-100 bg-brand-50/60 px-4">
          <Link
            to="/dashboard"
            onClick={closeAfterNavigate}
            className="flex min-w-0 items-center gap-2.5 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-300"
          >
            <BrandSeal size="xs" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight text-brand-700">
                {BRAND.systemName}
              </p>
              <p className="truncate text-[10px] leading-tight text-slate-500">
                {BRAND.universityName} · {BRAND.collegeName}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-300 md:hidden"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <nav aria-label="Main menu" className="min-h-0 flex-1 overflow-y-auto p-3">
          {groups.map((group) => (
            <div key={group.label} className="mb-4 last:mb-0">
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={`${item.to}-${item.label}`}>
                    <NavLink
                      to={item.to}
                      end={Boolean(item.exact)}
                      onClick={closeAfterNavigate}
                      className={({ isActive }) =>
                        `group flex items-center gap-3 rounded-lg border-l-2 px-3 py-2 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-brand-200 ${
                          isActive
                            ? 'border-brand-600 bg-brand-50 text-brand-800'
                            : 'border-transparent text-slate-600 hover:border-brand-200 hover:bg-slate-50 hover:text-slate-900'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span className={isActive ? 'text-brand-600' : 'text-slate-400 group-hover:text-slate-500'}>
                            {item.icon}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {activeRole && (
          <div className="shrink-0 border-t border-slate-100 px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Viewing as
            </p>
            <p className="truncate text-xs font-medium text-slate-700">
              {ROLE_LABELS[activeRole] || activeRole}
            </p>
          </div>
        )}
      </aside>
    </>
  );
}
