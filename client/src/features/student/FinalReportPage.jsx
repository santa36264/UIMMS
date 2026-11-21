import { useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import useStudentPlacement from './useStudentPlacement';
import { getFinalReportByPlacement, createFinalReport } from '../finalReports/api';
import { listPlacementDocuments, uploadPlacementDocument, downloadDocumentFile } from '../documents/api';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import StatusBadge from '../../components/ui/StatusBadge';
import { Select, Textarea } from '../../components/ui/Form';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { EmptyState, ErrorState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import { formatDateTime, formatBytes } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

/**
 * Final report (Master Fixation §16). Students upload a FINAL_REPORT document
 * (allowlisted type) and submit it for review. Exactly one submitted report
 * per placement is allowed — the backend enforces the @unique invariant.
 */
export default function FinalReportPage() {
  const { placement, loading, error, refresh } = useStudentPlacement();

  const [report, setReport] = useState(null);
  const [reportState, setReportState] = useState('loading'); // loading | none | found
  const [docs, setDocs] = useState([]);
  const [selectedDoc, setSelectedDoc] = useState('');
  const [comments, setComments] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const uploadInputRef = useRef(null);

  // Track whether there is unsaved draft work so we can warn before navigation.
  const isDirty = selectedDoc !== '' || comments.trim() !== '';
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && currentLocation.pathname !== nextLocation.pathname
  );

  useEffect(() => {
    if (!placement) {
      setReport(null);
      setReportState('none');
      return;
    }
    let cancelled = false;
    setReportState('loading');

    getFinalReportByPlacement(placement.id)
      .then((data) => {
        if (cancelled) return;
        setReport(data || null);
        setReportState(data ? 'found' : 'none');
      })
      .catch(() => {
        if (cancelled) return;
        setReport(null);
        setReportState('none');
      });

    listPlacementDocuments(placement.id)
      .then((body) => { if (!cancelled) setDocs(body.data || []); })
      .catch(() => { if (!cancelled) setDocs([]); });

    return () => { cancelled = true; };
  }, [placement]);

  const reportDocs = docs.filter((d) => d.type === 'FINAL_REPORT' && d.status !== 'REJECTED');

  const doUpload = async (file) => {
    try {
      const created = await uploadPlacementDocument(placement.id, { file, type: 'FINAL_REPORT' });
      toastSuccess('Final report uploaded');
      const body = await listPlacementDocuments(placement.id);
      setDocs(body.data || []);
      setSelectedDoc(created?.id || '');
    } catch (err) {
      toastError(getErrorMessage(err));
      throw err;
    }
  };

  const submit = async () => {
    if (!selectedDoc) {
      setFormError('Upload a final report document first.');
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      const created = await createFinalReport(placement.id, {
        documentId: selectedDoc,
        comments: comments.trim() || undefined,
      });
      setReport(created);
      setReportState('found');
      toastSuccess('Final report submitted for review');
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <PageHeader
      title="Final report"
      subtitle="Submit the final report for your own placement."
    />
  );

  if (loading || reportState === 'loading') {
    return (
      <div>
        {header}
        <Card><CardBody><SkeletonRow rows={6} /></CardBody></Card>
      </div>
    );
  }

  if (error || !placement) {
    return (
      <div>
        {header}
        {error ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : (
          <EmptyState title="No placement yet" description="A final report can only be submitted for an active placement." />
        )}
      </div>
    );
  }

  if (reportState === 'found' && report) {
    return (
      <div>
        {header}
        <Card className="max-w-2xl">
          <CardHeader
            title="Submitted final report"
            subtitle={report.submittedAt ? `Submitted ${formatDateTime(report.submittedAt)}` : `Created ${formatDateTime(report.createdAt)}`}
            action={<StatusBadge status={report.status} />}
          />
          <CardBody className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-100 px-3 py-2.5">
              <div className="min-w-0">
                <p className="font-medium text-slate-800">{report.document?.fileName || 'Final report document'}</p>
                <p className="text-xs text-slate-500">
                  {report.document?.mimeType || 'Document'} · {report.document?.fileSize ? formatBytes(report.document.fileSize) : '—'}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => downloadDocumentFile(report.document.id, report.document.fileName).catch((e) => toastError(getErrorMessage(e)))}
              >
                Download
              </Button>
            </div>
            {report.comments && (
              <div>
                <p className="text-xs font-medium text-slate-500">Your comments</p>
                <p className="text-slate-800">{report.comments}</p>
              </div>
            )}
            {['REVISION_REQUIRED', 'REJECTED'].includes(report.status) ? (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
                A revision request is pending. Please ask your coordinator for the review comments.
              </p>
            ) : null}
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div>
      {header}

      <Card className="max-w-2xl">
        <CardHeader title="Submit your final report" subtitle="Upload a FINAL_REPORT document, then submit it for review." />
        <CardBody className="space-y-4">
          {formError && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {formError}
            </p>
          )}

          {reportDocs.length === 0 ? (
            <div>
              <p className="mb-2 text-sm text-slate-600">No final-report document uploaded yet.</p>
              <input
                ref={uploadInputRef}
                type="file"
                accept=".pdf,.doc,.docx"
                className="sr-only"
                disabled={busy}
                onChange={(e) => { const file = e.target.files?.[0]; if (file) doUpload(file); }}
                aria-label="Upload final report document"
              />
              <Button
                variant="secondary"
                onClick={() => uploadInputRef.current?.click()}
                disabled={busy}
              >
                Upload final report (PDF/DOC)
              </Button>
            </div>
          ) : (
            <div>
              <Select
                label="Final report document"
                value={selectedDoc}
                onChange={(e) => setSelectedDoc(e.target.value)}
                hint="Choose the document to submit for review."
              >
                <option value="">Select a document</option>
                {reportDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fileName} — {d.status === 'VERIFIED' ? 'Verified' : 'Awaiting review'}
                  </option>
                ))}
              </Select>
              <input
                ref={uploadInputRef}
                type="file"
                accept=".pdf,.doc,.docx"
                className="sr-only"
                disabled={busy}
                onChange={(e) => { const file = e.target.files?.[0]; if (file) doUpload(file); }}
                aria-label="Upload another final report document"
              />
              <div className="mt-2">
                <Button variant="secondary" size="sm" onClick={() => uploadInputRef.current?.click()} disabled={busy}>
                  Upload another
                </Button>
              </div>
            </div>
          )}

          <Textarea
            label="Comments (optional)"
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder="Anything you would like to add for the reviewer."
            rows={3}
          />

          <div className="flex justify-end">
            <Button variant="brand" onClick={submit} loading={busy} disabled={reportDocs.length === 0}>
              Submit for review
            </Button>
          </div>
        </CardBody>
      </Card>

      {blocker.state === 'blocked' && (
        <ConfirmDialog
          open
          title="Leave without submitting?"
          message="You have an unsaved draft. If you leave now your changes will be lost."
          confirmLabel="Leave anyway"
          cancelLabel="Stay"
          onConfirm={() => blocker.proceed()}
          onClose={() => blocker.reset()}
        />
      )}
    </div>
  );
}
