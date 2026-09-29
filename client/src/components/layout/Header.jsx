import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useNotificationStore } from '../../stores/notificationStore';
import { listNotifications, markNotificationRead } from '../../features/notifications/api';
import { ROLE_LABELS } from '../../config/nav.jsx';
import { BRAND } from '../../config/brand';
import { apiBase } from '../../services/api';
import Dropdown, { DropdownItem } from '../ui/Dropdown';
import BrandSeal from '../brand/BrandSeal';
import { formatDateTime } from '../../utils/format';

function notificationTarget(n) {
  const parts = [];
  if (n.placementId) parts.push(`/placements/${n.placementId}`);
  else if (n.academicYearId) parts.push('/');
  return parts[0];
}

export default function Header({ onMenuClick }) {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const activeRole = useAuthStore((s) => s.activeRole);
  const setActiveRole = useAuthStore((s) => s.setActiveRole);
  const unread = useNotificationStore((s) => s.unread);
  const decrement = useNotificationStore((s) => s.decrement);
  const setUnread = useNotificationStore((s) => s.setUnread);
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const bellRef = useRef(null);
  const roleRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  useEffect(() => {
    if (!roleOpen) return undefined;
    const onClick = (e) => {
      if (roleRef.current && !roleRef.current.contains(e.target)) setRoleOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [roleOpen]);

  const fetchNotifications = async () => {
    try {
      const { data: items } = await listNotifications({ limit: 5 });
      setNotifications(items || []);
      const unreadCount = (items || []).filter((n) => !n.isRead).length;
      setUnread(unreadCount);
    } catch {
      /* backdrop covers failures */
    }
  };

  const viewNotification = async (id) => {
    const target = notificationTarget(notifications.find((n) => n.id === id));
    try {
      await markNotificationRead(id);
      decrement();
      setNotifications((list) => list.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    } catch {
      /* ignore */
    }
    setOpen(false);
    if (target) navigate(target);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Toggle navigation menu"
        className="rounded-md p-2 text-slate-600 hover:bg-slate-100 md:hidden"
      >
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      <Link
        to="/dashboard"
        className="flex min-w-0 items-center gap-2 rounded-md py-1 pr-2 hover:bg-slate-50"
      >
        <BrandSeal size="xs" className="md:hidden" />
        <span className="truncate text-sm font-semibold text-slate-700">
          {BRAND.systemName}
        </span>
      </Link>

      <div className="ml-auto flex items-center gap-2">
        {(user?.roles?.length || 0) > 1 && (
          <div ref={roleRef} className="relative">
            <button
              type="button"
              onClick={() => setRoleOpen((o) => !o)}
              aria-label="Switch role"
              className="flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <span className="hidden text-[10px] uppercase tracking-wide text-slate-400 sm:inline">As</span>
              <span>{ROLE_LABELS[activeRole] || activeRole}</span>
              <svg className="h-3 w-3 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {roleOpen && (
              <div className="absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-md border border-slate-200 bg-white py-1 shadow-lg">
                <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  View as
                </p>
                {(user?.roles || []).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      setActiveRole(role);
                      setRoleOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50 ${
                      role === activeRole ? 'font-semibold text-indigo-700' : 'text-slate-700'
                    }`}
                  >
                    <span>{ROLE_LABELS[role] || role}</span>
                    {role === activeRole && (
                      <svg className="h-4 w-4 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                ))}
                <p className="border-t border-slate-100 px-3 py-1.5 text-[10px] text-slate-400">
                  Navigation only — permissions stay server-side.
                </p>
              </div>
            )}
          </div>
        )}

        <div ref={bellRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setOpen((o) => !o);
              if (!open) fetchNotifications();
            }}
            aria-label="Notifications"
            className="relative rounded-md p-2 text-slate-600 hover:bg-slate-100"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white">
                {unread}
              </span>
            )}
          </button>
          {open && (
            <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg">
              <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
                <p className="text-xs font-semibold text-slate-700">Notifications</p>
                <button
                  type="button"
                  onClick={() => navigate('/notifications')}
                  className="text-xs text-indigo-600 hover:text-indigo-700"
                >
                  View all
                </button>
              </div>
              <ul className="max-h-72 overflow-y-auto">
                {notifications.length === 0 && (
                  <li className="px-3 py-4 text-center text-xs text-slate-400">No notifications</li>
                )}
                {notifications.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => viewNotification(n.id)}
                      className={`flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-slate-50 ${n.isRead ? '' : 'bg-indigo-50/60'}`}
                    >
                      <span className="text-xs font-medium text-slate-800">{n.title}</span>
                      {n.message && <span className="text-xs text-slate-500 line-clamp-2">{n.message}</span>}
                      <span className="text-[10px] text-slate-400">{formatDateTime(n.createdAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <Dropdown
          trigger={
            <button
              type="button"
              className="flex items-center gap-2 rounded-md p-1.5 hover:bg-slate-100"
            >
              <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-indigo-600 text-sm font-semibold text-white">
                {user?.photoUrl ? (
                  <img
                    src={`${apiBase}/public/profile-photos/${user.photoUrl}`}
                    alt=""
                    className="h-8 w-8 object-cover"
                  />
                ) : (
                  `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`
                )}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block text-xs font-medium text-slate-800">
                  {user ? `${user.firstName} ${user.lastName}` : ''}
                </span>
                <span className="block text-[10px] text-slate-500">
                  {activeRole ? ROLE_LABELS[activeRole] || activeRole : ''}
                </span>
              </span>
            </button>
          }
        >
          <DropdownItem onClick={() => navigate('/profile')}>Profile</DropdownItem>
          <DropdownItem onClick={() => navigate('/change-password')}>Change password</DropdownItem>
          <DropdownItem onClick={() => navigate('/notifications')}>Notifications</DropdownItem>
          <DropdownItem danger onClick={handleLogout}>
            Sign out
          </DropdownItem>
        </Dropdown>
      </div>
    </header>
  );
}