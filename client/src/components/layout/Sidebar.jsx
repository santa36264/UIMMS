import { NavLink, Link } from 'react-router-dom';
import { NavItemsForRoles } from '../../config/nav.jsx';
import { useAuthStore } from '../../stores/authStore';
import BrandSeal from '../brand/BrandSeal';
import { BRAND } from '../../config/brand';

export default function Sidebar({ open, onClose }) {
  const roles = useAuthStore((s) => s.user?.roles || []);
  const activeRole = useAuthStore((s) => s.activeRole) || roles[0] || null;
  const groups = NavItemsForRoles(activeRole ? [activeRole] : roles);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 transform border-r border-slate-200 bg-white transition-transform duration-200 md:relative md:h-full md:translate-x-0 md:flex-shrink-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <Link to="/dashboard" className="flex min-w-0 items-center gap-2.5">
            <BrandSeal size="xs" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight text-brand-700">
                {BRAND.systemName}
              </p>
              <p className="truncate text-[10px] leading-tight text-slate-400">
                {BRAND.universityName}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 md:hidden"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <nav className="h-[calc(100vh-4rem)] overflow-y-auto p-3">
          {groups.map((group) => (
            <div key={group.label} className="mb-4">
              <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.exact}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition ${
                          isActive
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`
                      }
                    >
                      <span className="text-slate-400">{item.icon}</span>
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}