import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import useStudentPlacement from './useStudentPlacement';
import { getInternshipProgress } from '../internshipProgress/api';
import { listPlacementDocuments, uploadPlacementDocument, downloadDocumentFile } from '../documents/api';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import StatusBadge from '../../components/ui/StatusBadge';
import { Select } from '../../components/ui/Form';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import { useNavigate } from 'react-router-dom';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

// ACCEPTANCE_LETTER is intentionally excluded: it has a dedicated review
// lifecycle and must be submitted from the Acceptance tab.
const UPLOAD_TYPES = ['HOST_AGREEMENT', 'LOGBOOK', 'FINAL_REPORT', 'COMPANY_EVALUATION', 'CLEARANCE_FORM', 'OTHER'];

function Stat({ label, value }) {
  return (
    <div className="rounded-md border border-slate-100 bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-lg font-semibold text-slate-800">{value ?? '—'}</p>
    </div>
  );
}

/**
 * Student "My placement" hub (Master Fixation E). Shows the student's own
 * placement, progress summary (internship-progress), assigned academic
 * supervisor, and the placement's document drawer (upload limited to the
 * allowlisted types; downloads are authenticated).
 */
export default function MyPlacementPage() {
  const navigate = useNavigate();
  const { placement, loading, error, refresh } = useStudentPlacement();

  const [progress, setProgress] = useState(null);
  const [docs, setDocs] = useState([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadType, setUploadType] = useState('OTHER');
  const [uploadFile, setUploadFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!placement) {
      setProgress(null);
      setDocs([]);
      return;
    }
    let cancelled = false;
    getInternshipProgress(placement.id)
      .then((p) => { if (!cancelled) setProgress(p); })
      .catch(() => { if (!cancelled) setProgress(null); });
    listPlacementDocuments(placement.id)
      .then((body) => { if (!cancelled) setDocs(body.data || []); })
      .catch(() => { if (!cancelled) setDocs([]); });
    return () => { cancelled = true; };
  }, [placement]);

  const duration = useMemo(() => progress?.durationProgress || null, [progress]);

  const openUpload = () => {
    setUploadType('OTHER');
    setUploadFile(null);
    setFormError('');
    setUploadOpen(true);
  };

  const doUpload = async () => {
    if (!uploadFile) {
      setFormError('Choose a file to upload.');
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      await uploadPlacementDocument(placement.id, { file: uploadFile, type: uploadType });
      toastSuccess('Document uploaded for review');
      setUploadOpen(false);
      const body = await listPlacementDocuments(placement.id);
      setDocs(body.data || []);
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div>
        <PageHeader title="My placement" subtitle="Your internship placement overview." />
        <Card><CardBody><SkeletonRow rows={6} /></CardBody></Card>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <PageHeader title="My placement" subtitle="Your internship placement overview." />
        <EmptyState title="Could not load your placement" description={error} action={<Button variant="secondary" onClick={refresh}>Try again</Button>} />
      </div>
    );
  }

  if (!placement) {
    return (
      <div>
        <PageHeader title="My placement" subtitle="Your internship placement overview." />
        <EmptyState
          title="No placement yet"
          description="Once a placement is assigned to you, its details and your progress will appear here."
          action={<Button onClick={() => navigate('/placement-requests')}>View my requests</Button>}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="My placement"
        subtitle="Your internship placement overview."
        actions={<Button variant="secondary" onClick={refresh}>Refresh</Button>}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Placement" subtitle={placement.student?.user?.firstName ? `${placement.student.user.firstName} ${placement.student.user.lastName}` : undefined} />
          <CardBody className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-slate-500">Organization</p>
              <p className="font-medium text-slate-800">{placement.organization?.name || '—'}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-slate-500">Department</p>
                <p className="text-slate-800">{placement.department?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <StatusBadge status={placement.status} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-slate-500">Start date</p>
                <p className="text-slate-800">{formatDate(placement.startDate)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Expected end</p>
                <p className="text-slate-800">{formatDate(placement.expectedEndDate)}</p>
              </div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Progress"
            subtitle="Live internship progress"
            action={placement.id ? <Link className="text-xs font-medium text-indigo-600" to="/logbook">Open logbook</Link> : null}
          />
          <CardBody className="space-y-4">
            {!progress ? (
              <p className="text-sm text-slate-500">Progress is not available yet.</p>
            ) : (
              <>
                {duration ? (
                  <div>
                    <div className="mb-1 flex items-baseline justify-between text-xs">
                      <span className="text-slate-500">Duration progress</span>
                      <span className="font-semibold text-slate-800">{duration.percentComplete}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-indigo-600" style={{ width: `${Math.min(duration.percentComplete, 100)}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Day {duration.elapsedDays} of {duration.totalDays}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">Duration progress is shown once start and end dates are set.</p>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <Stat label="Activities" value={progress.dailyActivities?.total} />
                  <Stat label="Submitted" value={progress.dailyActivities?.submitted} />
                  <Stat label="Weekly reports" value={progress.weeklyReports?.total} />
                  <Stat label="Approved" value={progress.weeklyReports?.approved} />
                  <Stat label="Attendance" value={progress.attendance?.total} />
                  <Stat label="Visits" value={progress.supervisionVisits?.total} />
                </div>
              </>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Academic supervisor" />
          <CardBody className="text-sm">
            {progress?.academicSupervisor ? (
              <div className="space-y-2">
                <p className="font-medium text-slate-800">{progress.academicSupervisor.name}</p>
                <p className="text-xs text-slate-500">{progress.academicSupervisor.specialization || '—'}</p>
                {progress.academicSupervisor.assignedAt && (
                  <p className="text-xs text-slate-400">Assigned {formatDate(progress.academicSupervisor.assignedAt)}</p>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No approved academic supervisor assignment yet.</p>
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Documents"
          subtitle="Uploads are queued for coordinator review."
          action={<Button size="sm" onClick={openUpload}>Upload document</Button>}
        />
        <CardBody>
          {docs.length === 0 ? (
            <EmptyState title="No documents yet" description="Upload your acceptance letter, host agreement, logbook, final report or clearance form here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Type</th>
                    <th className="px-2 py-2 font-medium">File</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {docs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50">
                      <td className="px-2 py-2.5"><Badge tone="slate">{doc.type}</Badge></td>
                      <td className="px-2 py-2.5 text-slate-700">{doc.fileName || '—'}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={doc.status} /></td>
                      <td className="px-2 py-2.5 text-right">
                        <Button variant="secondary" size="sm" onClick={() => downloadDocumentFile(doc.id, doc.fileName).catch((e) => toastError(getErrorMessage(e)))}>
                          Download
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload document"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setUploadOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={doUpload} loading={busy}>Upload</Button>
          </div>
        }
      >
        {formError && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
        <div className="space-y-3">
          <Select label="Document type" required value={uploadType} onChange={(e) => setUploadType(e.target.value)}>
            {UPLOAD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">File</label>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-indigo-700 hover:file:bg-indigo-100"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}