import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useNotificationStore } from '../../stores/notificationStore';
import { listNotifications, markNotificationRead } from '../../features/notifications/api';
import { ROLE_LABELS } from '../../config/nav.jsx';
import { BRAND } from '../../config/brand';
import { apiBase } from '../../services/api';
import BrandSeal from '../brand/BrandSeal';
import { formatDateTime } from '../../utils/format';
import { getBreadcrumbs } from '../ui/Breadcrumbs.jsx';

function notificationTarget(notification) {
  if (!notification) return null;
  if (notification.placementId) return `/placements/${notification.placementId}`;
  if (notification.academicYearId) return '/';
  return null;
}

function useDismiss(ref, active, close) {
  useEffect(() => {
    if (!active) return undefined;
    const onPointerDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) close();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [ref, active, close]);
}

function ChevronDown({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
  );
}

function MenuItem({ children, onClick, danger }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`block w-full px-4 py-2 text-left text-sm transition-colors hover:bg-slate-50 focus:bg-slate-50 focus:outline-none ${
        danger ? 'text-red-600' : 'text-slate-700'
      }`}
    >
      {children}
    </button>
  );
}

export default function Header({ onMenuClick, sidebarOpen = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const activeRole = useAuthStore((s) => s.activeRole);
  const setActiveRole = useAuthStore((s) => s.setActiveRole);

  // `unread` comes from the notification store's meta.total sync — never from
  // the five rows fetched for the dropdown.
  const unread = useNotificationStore((s) => s.unread);
  const refreshUnread = useNotificationStore((s) => s.refreshUnread);

  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const bellRef = useRef(null);
  const roleRef = useRef(null);
  const profileRef = useRef(null);

  useDismiss(bellRef, notificationsOpen, () => setNotificationsOpen(false));
  useDismiss(roleRef, roleOpen, () => setRoleOpen(false));
  useDismiss(profileRef, profileOpen, () => setProfileOpen(false));

  const fetchNotifications = async () => {
    try {
      const { data } = await listNotifications({ limit: 5 });
      setNotifications(data || []);
    } catch {
      /* leave the list empty; the badge keeps its authoritative value */
    }
  };

  const toggleNotifications = () => {
    const next = !notificationsOpen;
    setNotificationsOpen(next);
    setRoleOpen(false);
    setProfileOpen(false);
    if (next) {
      fetchNotifications();
      refreshUnread();
    }
  };

  const viewNotification = async (id) => {
    const listed = notifications.find((n) => n.id === id);
    try {
      const updated = await markNotificationRead(id);
      const isRead = typeof updated?.isRead === 'boolean' ? updated.isRead : true;
      setNotifications((list) => list.map((n) => (n.id === id ? { ...n, isRead } : n)));
      await refreshUnread();

      // Prefer the server response, but merge with the listed row so a sparse
      // PATCH response cannot cause an undefined-target crash.
      const target = notificationTarget({ ...(listed || {}), ...(updated || {}) });
      setNotificationsOpen(false);
      if (target) navigate(target);
    } catch {
      /* do not change local read state when the server rejected the update */
    }
  };

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const goTo = (path) => {
    setProfileOpen(false);
    navigate(path);
  };

  const roles = user?.roles || [];
  const currentRoleLabel = activeRole ? ROLE_LABELS[activeRole] || activeRole : '';
  const displayName = user
    ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Account'
    : 'Account';
  const crumbs = getBreadcrumbs(location.pathname);
  const pageLabel = crumbs[crumbs.length - 1]?.label || BRAND.systemName;

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 sm:gap-4 sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={sidebarOpen}
        aria-controls="app-sidebar"
        className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-300 md:hidden"
      >
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      <Link
        to="/dashboard"
        className="flex min-w-0 items-center gap-2 rounded-md py-1 pr-2 focus:outline-none focus:ring-2 focus:ring-brand-300 md:hidden"
      >
        <BrandSeal size="xs" />
        <span className="truncate text-sm font-semibold text-slate-700">
          {BRAND.systemName}
        </span>
      </Link>

      <div className="hidden min-w-0 items-center gap-2 md:flex">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Workspace
        </span>
        <span className="h-4 w-px bg-slate-200" aria-hidden="true" />
        <span className="truncate text-sm font-semibold text-slate-700">{pageLabel}</span>
      </div>

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        {roles.length > 1 && (
          <div ref={roleRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setRoleOpen((open) => !open);
                setNotificationsOpen(false);
                setProfileOpen(false);
              }}
              aria-haspopup="menu"
              aria-expanded={roleOpen}
              aria-controls="role-menu"
              aria-label={`Switch role, currently ${currentRoleLabel}`}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-300"
            >
              <span className="hidden text-[10px] uppercase tracking-wide text-slate-400 sm:inline">As</span>
              <span className="max-w-[9rem] truncate">{currentRoleLabel}</span>
              <ChevronDown />
            </button>
            {roleOpen && (
              <div
                id="role-menu"
                role="menu"
                aria-label="Switch viewing role"
                className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
              >
                <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  View as
                </p>
                {roles.map((role) => (
                  <button
                    key={role}
                    type="button"
                    role="menuitemradio"
                    aria-checked={role === activeRole}
                    onClick={() => {
                      setActiveRole(role);
                      setRoleOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50 focus:bg-slate-50 focus:outline-none ${
                      role === activeRole ? 'font-semibold text-brand-700' : 'text-slate-700'
                    }`}
                  >
                    <span>{ROLE_LABELS[role] || role}</span>
                    {role === activeRole && (
                      <svg className="h-4 w-4 text-brand-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                ))}
                <p className="border-t border-slate-100 px-3 py-1.5 text-[10px] leading-snug text-slate-400">
                  Navigation only — permissions stay server-side.
                </p>
              </div>
            )}
          </div>
        )}

        <div ref={bellRef} className="relative">
          <button
            type="button"
            onClick={toggleNotifications}
            aria-haspopup="dialog"
            aria-expanded={notificationsOpen}
            aria-controls="notifications-panel"
            aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
            className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-300"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            {unread > 0 && (
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold text-white ring-2 ring-white"
              >
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </button>
          {notificationsOpen && (
            <div
              id="notifications-panel"
              role="dialog"
              aria-label="Recent notifications"
              className="absolute right-0 z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2.5">
                <p className="text-xs font-semibold text-slate-800">
                  Notifications
                  {unread > 0 && (
                    <span className="ml-1.5 rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                      {unread} new
                    </span>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen(false);
                    navigate('/notifications');
                  }}
                  className="rounded text-xs font-medium text-brand-600 hover:text-brand-700 hover:underline focus:outline-none focus:ring-2 focus:ring-brand-300"
                >
                  View all
                </button>
              </div>
              <ul className="max-h-72 overflow-y-auto">
                {notifications.length === 0 && (
                  <li className="px-3 py-6 text-center text-xs text-slate-400">
                    No notifications yet
                  </li>
                )}
                {notifications.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => viewNotification(n.id)}
                      className={`flex w-full flex-col gap-0.5 border-l-2 px-3 py-2 text-left transition-colors hover:bg-slate-50 focus:bg-slate-50 focus:outline-none ${
                        n.isRead ? 'border-transparent' : 'border-brand-500 bg-brand-50/50'
                      }`}
                    >
                      <span className="flex items-center gap-2 text-xs font-medium text-slate-800">
                        {!n.isRead && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" aria-hidden="true" />}
                        <span className="truncate">{n.title}</span>
                      </span>
                      {n.message && <span className="line-clamp-2 text-xs text-slate-500">{n.message}</span>}
                      <span className="text-[10px] text-slate-400">{formatDateTime(n.createdAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((open) => !open);
              setNotificationsOpen(false);
              setRoleOpen(false);
            }}
            aria-haspopup="menu"
            aria-expanded={profileOpen}
            aria-controls="profile-menu"
            aria-label="Open account menu"
            className="flex items-center gap-2 rounded-lg p-1 text-slate-600 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-300"
          >
            <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-brand-600 text-xs font-semibold text-white">
              {user?.photoUrl ? (
                <img
                  src={`${apiBase}/public/profile-photos/${user.photoUrl}`}
                  alt=""
                  className="h-8 w-8 object-cover"
                />
              ) : (
                `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}` || '?'
              )}
            </span>
            <span className="hidden text-left sm:block">
              <span className="block max-w-[10rem] truncate text-xs font-medium text-slate-800">
                {displayName}
              </span>
              <span className="block max-w-[10rem] truncate text-[10px] text-slate-500">
                {currentRoleLabel}
              </span>
            </span>
            <ChevronDown className="hidden h-3 w-3 text-slate-400 sm:block" />
          </button>
          {profileOpen && (
            <div
              id="profile-menu"
              role="menu"
              aria-label="Account"
              className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
            >
              <div className="border-b border-slate-100 px-4 py-2">
                <p className="truncate text-xs font-semibold text-slate-800">{displayName}</p>
                <p className="truncate text-[11px] text-slate-500">{currentRoleLabel}</p>
              </div>
              <MenuItem onClick={() => goTo('/profile')}>Profile</MenuItem>
              <MenuItem onClick={() => goTo('/change-password')}>Change password</MenuItem>
              <MenuItem onClick={() => goTo('/notifications')}>Notifications</MenuItem>
              <div className="my-1 border-t border-slate-100" />
              <MenuItem danger onClick={handleLogout}>Sign out</MenuItem>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
