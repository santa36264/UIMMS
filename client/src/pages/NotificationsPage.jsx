import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listNotifications, markNotificationRead, markAllNotificationsRead } from '../features/notifications/api';
import { useNotificationStore } from '../stores/notificationStore';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card, { CardBody } from '../components/ui/Card';
import { ErrorState, EmptyState } from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import PageHeader from '../components/ui/PageHeader';
import { SkeletonRow } from '../components/ui/Skeleton';
import { formatDateTime } from '../utils/format';
import { getErrorMessage } from '../services/api';
import { toastSuccess } from '../components/ui/Toast';

function notificationTarget(n) {
  if (n.placementId) return `/placements/${n.placementId}`;
  return '/';
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [data, setData] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const refreshUnread = useNotificationStore((s) => s.refreshUnread);

  const load = useCallback(async (p) => {
    setLoading(true);
    setError('');
    try {
      const body = await listNotifications({ page: p, limit: 10 });
      setData(body.data || []);
      setMeta(body.meta || { page: p, limit: 10 });
      refreshUnread();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [refreshUnread]);

  useEffect(() => {
    load(page);
  }, [load, page]);

  const readOne = async (n) => {
    if (!n.isRead) {
      try {
        const updated = await markNotificationRead(n.id);
        const isRead = typeof updated?.isRead === 'boolean' ? updated.isRead : true;
        setData((list) => list.map((x) => (x.id === n.id ? { ...x, isRead } : x)));
        await refreshUnread();
      } catch (err) {
        // The server rejected the write: drop the optimistic flag and pull the
        // authoritative list + unread total back instead of drifting.
        await load(page);
        await refreshUnread();
        setError(getErrorMessage(err));
      }
    }
    const target = notificationTarget(n);
    if (target) navigate(target);
  };

  const readAll = async () => {
    try {
      await markAllNotificationsRead();
      setData((list) => list.map((x) => ({ ...x, isRead: true })));
      await refreshUnread();
      toastSuccess('All notifications marked as read.');
    } catch (err) {
      setError(getErrorMessage(err));
      await refreshUnread();
    }
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Updates about your placements, assignments and approvals."
        actions={
          <Button variant="secondary" size="sm" onClick={readAll}>
            Mark all read
          </Button>
        }
      />

      {error && <div className="mb-4"><ErrorState message={error} onRetry={() => load(page)} /></div>}

      <Card>
        <CardBody>
          {loading ? (
            <SkeletonRow rows={5} />
          ) : data.length === 0 ? (
            <EmptyState title="No notifications" description="You have no notifications yet." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => readOne(n)}
                    className={`flex w-full flex-col gap-1 px-2 py-3 text-left hover:bg-slate-50 ${
                      n.isRead ? '' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {!n.isRead && <span className="h-2 w-2 rounded-full bg-indigo-500" />}
                      <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                      {n.type && <Badge tone="blue">{n.type}</Badge>}
                    </span>
                    {n.message && <span className="text-sm text-slate-600">{n.message}</span>}
                    <span className="text-xs text-slate-400">{formatDateTime(n.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Pagination page={page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />
    </div>
  );
}