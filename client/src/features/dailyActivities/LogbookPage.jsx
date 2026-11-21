import { useEffect, useState } from 'react';
import { listActivities, createActivity, updateActivity, deleteActivity, submitActivity } from './api';
import { listPlacements } from '../placements/api';
import ReportingRequirementsPanel from '../internshipConfigurations/ReportingRequirementsPanel';
import usePagedList from '../../hooks/usePagedList';
import useOnlineStatus from '../../hooks/useOnlineStatus';
import {
  enqueueDailyActivity,
  listQueue,
  removeQueuedItem,
  syncPendingActivities,
} from '../../offline/dailyActivityQueue';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input, Textarea } from '../../components/ui/Form';
import SearchablePicker from '../../components/ui/SearchablePicker';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import useSyncStore from '../../stores/syncStore';
import { toastSuccess, toastError, toastInfo } from '../../components/ui/Toast';

// Statuses a placement must have to accept a logbook entry. Sent to the server
// as `statuses` so filtering happens before pagination. The old dropdown
// fetched a fixed first 100 rows and filtered in the browser, which silently
// hid every matching placement beyond that page.
const PLACEMENT_STATUSES = 'ACTIVE,LETTER_GENERATED,COMPANY_ACCEPTED';

const placementLabel = (p) =>
  `${p.organization?.name || 'Placement'} · ${p.startDate ? new Date(p.startDate).toLocaleDateString() : '—'}`;

const placementFetcher = (p) => listPlacements({ ...p, statuses: PLACEMENT_STATUSES });

export default function LogbookPage() {
  const online = useOnlineStatus();

  const [placementId, setPlacementId] = useState('');
  const [queue, setQueue] = useState([]);
  const [syncing, setSyncing] = useState(false);

  const { data, meta, loading, error, setPage, setFilter, refresh } = usePagedList(
    (p) => listActivities(p),
    { defaultParams: { limit: 10 } }
  );

  const loadQueue = async () => {
    setQueue(await listQueue());
  };

  useEffect(() => {
    loadQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyPlacement = (id) => {
    setPlacementId(id);
    setFilter({ placementId: id || undefined, page: 1 });
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const result = await syncPendingActivities();
      await loadQueue();
      await useSyncStore.getState().refreshPendingCount();
      refresh();
      if (result.synced > 0) toastSuccess(`${result.synced} entry(ies) synced`);
      if (result.failed > 0) toastError(`${result.failed} entry(ies) failed validation`);
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setSyncing(false);
    }
  };

  // Auto-flush the offline queue as soon as connectivity returns, so that
  // entries saved offline become visible to supervisors/HOD/coordinator
  // without a manual "Sync now" click.
  useEffect(() => {
    if (!online || queue.length === 0) return;
    handleSync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  return (
    <div>
      <PageHeader
        title="Logbook"
        subtitle="Your daily activity journal for your placement."
      />

      <ReportingRequirementsPanel />

      {!online && (
        <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          You are offline. New entries are saved locally and will be synced when you reconnect.
        </div>
      )}

      {queue.length > 0 && (
        <Card className="mb-4">
          <CardHeader
            title="Pending offline entries"
            subtitle={`${queue.length} saved on this device`}
            action={
              online ? (
                <Button size="sm" loading={syncing} onClick={handleSync}>Sync now</Button>
              ) : null
            }
          />
          <CardBody className="space-y-2">
            {queue.map((item) => (
              <div key={item.localId} className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2 text-sm">
                <span className="flex items-center gap-2">
                  <span className="text-slate-700">
                    {formatDate(item.payload.activityDate)} · Week {item.payload.weekNumber}
                  </span>
                  {item.state === 'failed' ? (
                    <StatusBadge status="rejected" label="SYNC FAILED" tooltip={item.error} />
                  ) : syncing ? (
                    <StatusBadge status="syncing" label="SYNCING" />
                  ) : !online ? (
                    <StatusBadge status="warning" label="SYNC PENDING" />
                  ) : (
                    <StatusBadge status="draft" label="LOCAL DRAFT" />
                  )}
                </span>
                <Button variant="secondary" size="sm" onClick={async () => { await removeQueuedItem(item.localId); loadQueue(); }}>Remove</Button>
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-start gap-3">
        <SearchablePicker
          className="w-full max-w-sm"
          name="logbook-placement-filter"
          value={placementId}
          onChange={applyPlacement}
          fetcher={placementFetcher}
          getLabel={placementLabel}
          placeholder="Filter by organization…"
          allowEmpty
          autoSelectSingle
          emptyLabel="All my placements"
          pageSize={10}
          listMaxHeight="max-h-40"
        />
        <LogbookEntryModal online={online} onSaved={() => { refresh(); loadQueue(); }} />
      </div>

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />
        </div>
      )}

      <Card>
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState
              title="No logbook entries"
              description="Record your daily activities to keep your logbook up to date."
            />
          ) : (
            <div className="space-y-3">
              {data.map((a) => (
                <div key={a.id} className="rounded-md border border-slate-100 px-3 py-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-800">{formatDate(a.activityDate)}</span>
                      <span className="text-xs text-slate-400">Week {a.weekNumber}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={a.status} />
                      {a.status === 'DRAFT' && (
                        <div className="flex gap-1">
                          <ConfirmSubmitActivity id={a.id} onSubmitted={() => refresh()} />
                          <EntryEditModal activity={a} onSaved={() => refresh()} />
                          <ConfirmDeleteActivity id={a.id} onDeleted={() => refresh()} />
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{a.activities}</p>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />
    </div>
  );
}

const EMPTY_FORM = { activityDate: '', weekNumber: '', activities: '', skillsCompetencies: '', challenges: '', studentReflection: '' };

function LogbookEntryModal({ online, onSaved }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const openModal = () => {
    setForm({
      ...EMPTY_FORM,
      activityDate: new Date().toISOString().slice(0, 10),
      weekNumber: Number(new Date().getDay() === 0 ? 1 : Math.ceil(new Date().getDate() / 7)),
    });
    setErr('');
    setOpen(true);
  };

  const save = async () => {
    if (!form.placementId || !form.activityDate || !form.weekNumber || !form.activities?.trim()) {
      setErr('Placement, date, week number and activities are required.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const payload = {
        placementId: form.placementId,
        activityDate: form.activityDate,
        weekNumber: Number(form.weekNumber),
        activities: form.activities,
        skillsCompetencies: form.skillsCompetencies || undefined,
        challenges: form.challenges || undefined,
        studentReflection: form.studentReflection || undefined,
      };
      if (online) {
        await createActivity(payload);
        toastSuccess('Entry saved to logbook');
      } else {
        await enqueueDailyActivity(payload);
        await useSyncStore.getState().markEnqueued();
        toastInfo('Entry saved offline — will sync when you reconnect');
      }
      setOpen(false);
      onSaved();
    } catch (error) {
      setErr(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button size="sm" onClick={openModal}>New entry</Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New logbook entry"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={save} loading={busy}>
              {online ? 'Save to logbook' : 'Save offline'}
            </Button>
          </div>
        }
      >
        {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <div className="space-y-3">
          <SearchablePicker
            label="Placement"
            name="logbook-entry-placement"
            value={form.placementId || ''}
            onChange={(id) => setForm((f) => ({ ...f, placementId: id }))}
            fetcher={placementFetcher}
            getLabel={placementLabel}
            placeholder="Search organization…"
            pageSize={10}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input type="date" label="Date" required value={form.activityDate || ''} onChange={(e) => setForm((f) => ({ ...f, activityDate: e.target.value }))} />
            <Input type="number" label="Week number" required min={1} value={form.weekNumber || ''} onChange={(e) => setForm((f) => ({ ...f, weekNumber: e.target.value }))} />
          </div>
          <Textarea label="Activities performed" required rows={3} value={form.activities || ''} onChange={(e) => setForm((f) => ({ ...f, activities: e.target.value }))} />
          <Textarea label="Skills & competencies" rows={2} value={form.skillsCompetencies || ''} onChange={(e) => setForm((f) => ({ ...f, skillsCompetencies: e.target.value }))} />
          <Textarea label="Challenges faced" rows={2} value={form.challenges || ''} onChange={(e) => setForm((f) => ({ ...f, challenges: e.target.value }))} />
          <Textarea label="Student reflection" rows={2} value={form.studentReflection || ''} onChange={(e) => setForm((f) => ({ ...f, studentReflection: e.target.value }))} />
        </div>
      </Modal>
    </>
  );
}

function EntryEditModal({ activity, onSaved }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => {
        setForm({
          activityDate: (activity.activityDate || '').slice(0, 10),
          weekNumber: activity.weekNumber,
          activities: activity.activities,
          skillsCompetencies: activity.skillsCompetencies || '',
          challenges: activity.challenges || '',
          studentReflection: activity.studentReflection || '',
        });
        setErr('');
        setOpen(true);
      }}>
        Edit
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Edit logbook entry"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button
              onClick={async () => {
                setBusy(true);
                setErr('');
                try {
                  await updateActivity(activity.id, {
                    activityDate: form.activityDate || undefined,
                    weekNumber: form.weekNumber ? Number(form.weekNumber) : undefined,
                    activities: form.activities || undefined,
                    skillsCompetencies: form.skillsCompetencies || undefined,
                    challenges: form.challenges || undefined,
                    studentReflection: form.studentReflection || undefined,
                  });
                  toastSuccess('Entry updated');
                  setOpen(false);
                  onSaved();
                } catch (error) {
                  setErr(getErrorMessage(error));
                } finally {
                  setBusy(false);
                }
              }}
              loading={busy}
            >
              Save
            </Button>
          </div>
        }
      >
        {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input type="date" label="Date" value={form.activityDate || ''} onChange={(e) => setForm((f) => ({ ...f, activityDate: e.target.value }))} />
            <Input type="number" label="Week number" min={1} value={form.weekNumber || ''} onChange={(e) => setForm((f) => ({ ...f, weekNumber: e.target.value }))} />
          </div>
          <Textarea label="Activities performed" rows={3} value={form.activities || ''} onChange={(e) => setForm((f) => ({ ...f, activities: e.target.value }))} />
          <Textarea label="Skills & competencies" rows={2} value={form.skillsCompetencies || ''} onChange={(e) => setForm((f) => ({ ...f, skillsCompetencies: e.target.value }))} />
          <Textarea label="Challenges faced" rows={2} value={form.challenges || ''} onChange={(e) => setForm((f) => ({ ...f, challenges: e.target.value }))} />
          <Textarea label="Student reflection" rows={2} value={form.studentReflection || ''} onChange={(e) => setForm((f) => ({ ...f, studentReflection: e.target.value }))} />
        </div>
      </Modal>
    </>
  );
}

function ConfirmDeleteActivity({ id, onDeleted }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button variant="danger" size="sm" onClick={() => setOpen(true)}>Delete</Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        loading={busy}
        onConfirm={async () => {
          setBusy(true);
          try {
            await deleteActivity(id);
            toastSuccess('Entry deleted');
            onDeleted();
          } catch (err) {
            toastError(getErrorMessage(err));
          } finally {
            setBusy(false);
            setOpen(false);
          }
        }}
        title="Delete logbook entry?"
        message="This cannot be undone. Only draft entries can be deleted."
      />
    </>
  );
}

function ConfirmSubmitActivity({ id, onSubmitted }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>Submit</Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        loading={busy}
        onConfirm={async () => {
          setBusy(true);
          try {
            await submitActivity(id);
            toastSuccess('Entry submitted successfully');
            onSubmitted();
          } catch (err) {
            toastError(getErrorMessage(err));
          } finally {
            setBusy(false);
            setOpen(false);
          }
        }}
        title="Submit logbook entry?"
        message="Once submitted, this entry will be visible to your supervisors and cannot be edited or deleted."
      />
    </>
  );
}