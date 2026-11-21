import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import { EmptyState, ErrorState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import ProgressBar from '../../components/ui/ProgressBar';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { humanizeStatus } from '../../constants';

// ACCEPTANCE_LETTER is intentionally excluded: it has a dedicated review
// lifecycle and must be submitted from the Acceptance tab.
const UPLOAD_TYPES = ['HOST_AGREEMENT', 'LOGBOOK', 'FINAL_REPORT', 'COMPANY_EVALUATION', 'CLEARANCE_FORM', 'OTHER'];

function Stat({ label, value }) {
  return (
    <div className="rounded-md border border-slate-100 bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-lg font-semibold tabular-nums text-slate-800">{value ?? '—'}</p>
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

  const pageHeader = (
    <PageHeader
      title="My placement"
      subtitle="Your internship placement overview."
      actions={<Button variant="secondary" onClick={refresh}>Refresh</Button>}
    />
  );

  if (loading) {
    return (
      <div>
        {pageHeader}
        <Card><CardBody><SkeletonRow rows={6} /></CardBody></Card>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        {pageHeader}
        <ErrorState message={error} onRetry={refresh} />
      </div>
    );
  }

  if (!placement) {
    return (
      <div>
        {pageHeader}
        <EmptyState
          title="No placement yet"
          description="Once a placement is assigned to you, its details and your progress will appear here."
          action={<Button variant="brand" onClick={() => navigate('/placement-requests')}>View my requests</Button>}
        />
      </div>
    );
  }

  return (
    <div>
      {pageHeader}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader
            title="Placement"
            subtitle={placement.student?.user?.firstName
              ? `${placement.student.user.firstName} ${placement.student.user.lastName}`
              : undefined}
          />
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
            action={placement.id ? (
              <Link className="text-xs font-medium text-brand-700 hover:underline" to="/logbook">Open logbook</Link>
            ) : null}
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
                      <span className="font-semibold tabular-nums text-slate-800">{duration.percentComplete}%</span>
                    </div>
                    <ProgressBar
                      value={duration.percentComplete}
                      max={100}
                      label={`Duration progress: ${duration.percentComplete}%`}
                      showLabel={false}
                    />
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
          <CardHeader title="Academic supervisor" subtitle="Approved assignment for your placement." />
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
          action={<Button variant="brand" size="sm" onClick={openUpload}>Upload document</Button>}
        />
        <CardBody className="p-0 sm:p-0">
          {docs.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No documents yet"
                description="Upload a host agreement, logbook, final report or clearance form here."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th scope="col" className="px-2 py-2 font-medium">Type</th>
                    <th scope="col" className="px-2 py-2 font-medium">File</th>
                    <th scope="col" className="px-2 py-2 font-medium">Status</th>
                    <th scope="col" className="px-2 py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {docs.map((doc) => (
                    <tr key={doc.id} className="transition hover:bg-brand-50/30">
                      <td className="px-2 py-2.5"><Badge tone="slate">{humanizeStatus(doc.type)}</Badge></td>
                      <td className="px-2 py-2.5 text-slate-700">{doc.fileName || '—'}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={doc.status} /></td>
                      <td className="px-2 py-2.5 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => downloadDocumentFile(doc.id, doc.fileName).catch((e) => toastError(getErrorMessage(e)))}
                        >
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
        size="md"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setUploadOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="brand" onClick={doUpload} loading={busy}>Upload</Button>
          </div>
        }
      >
        {formError && (
          <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {formError}
          </p>
        )}
        <div className="space-y-3">
          <Select label="Document type" required value={uploadType} onChange={(e) => setUploadType(e.target.value)}>
            {UPLOAD_TYPES.map((t) => <option key={t} value={t}>{humanizeStatus(t)}</option>)}
          </Select>
          <div>
            <label htmlFor="placement-document-file" className="mb-1 block text-sm font-medium text-slate-700">File</label>
            <input
              id="placement-document-file"
              type="file"
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-brand-700 hover:file:bg-brand-100"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
