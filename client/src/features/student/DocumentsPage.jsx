import { useEffect, useState } from 'react';
import useStudentPlacement from './useStudentPlacement';
import {
  listPlacementDocuments,
  uploadPlacementDocument,
  downloadDocumentFile,
  getDocumentFileUrl,
} from '../documents/api';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import StatusBadge from '../../components/ui/StatusBadge';
import { Select } from '../../components/ui/Form';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import { formatDateTime, formatBytes } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

// ACCEPTANCE_LETTER is intentionally excluded: it has a dedicated review
// lifecycle and must be submitted from the Acceptance tab.
const UPLOAD_TYPES = [
  'HOST_AGREEMENT',
  'LOGBOOK',
  'FINAL_REPORT',
  'COMPANY_EVALUATION',
  'CLEARANCE_FORM',
  'OTHER',
];

const TYPE_LABELS = {
  SUPPORT_LETTER: 'Support Letter',
  ACCEPTANCE_LETTER: 'Acceptance Letter',
  HOST_AGREEMENT: 'Host Agreement',
  LOGBOOK: 'Logbook',
  FINAL_REPORT: 'Final Report',
  COMPANY_EVALUATION: 'Company Evaluation',
  CLEARANCE_FORM: 'Clearance Form',
  OTHER: 'Other',
};

export default function DocumentsPage() {
  const { placement, loading: placementLoading, error: placementError } = useStudentPlacement();

  const [docs, setDocs] = useState([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState('');
  const [uploadType, setUploadType] = useState('OTHER');
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState('');

  const loadDocs = async (placementId) => {
    setDocsLoading(true);
    setDocsError('');
    try {
      const body = await listPlacementDocuments(placementId);
      setDocs(body.data || []);
    } catch (err) {
      setDocsError(getErrorMessage(err));
    } finally {
      setDocsLoading(false);
    }
  };

  useEffect(() => {
    if (placement?.id) loadDocs(placement.id);
    else setDocs([]);
  }, [placement?.id]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !placement) return;
    e.target.value = '';
    setUploading(true);
    try {
      await uploadPlacementDocument(placement.id, { file, type: uploadType });
      toastSuccess('Document uploaded');
      loadDocs(placement.id);
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc) => {
    setDownloading(doc.id);
    try {
      await downloadDocumentFile(doc.id, doc.fileName);
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setDownloading('');
    }
  };

  if (placementLoading) {
    return (
      <div>
        <PageHeader title="My Documents" subtitle="Upload and manage your internship documents." />
        <Card><CardBody><SkeletonRow rows={4} /></CardBody></Card>
      </div>
    );
  }

  if (placementError || !placement) {
    return (
      <div>
        <PageHeader title="My Documents" subtitle="Upload and manage your internship documents." />
        <EmptyState
          title="No placement yet"
          description="Documents are linked to an active placement. You don't have one yet."
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="My Documents"
        subtitle={`Documents for your placement at ${placement.organization?.name || 'your organisation'}.`}
      />

      {/* Upload section */}
      <Card className="mb-4 max-w-2xl">
        <CardHeader title="Upload a document" subtitle="PDF, PNG, or JPEG — max 10 MB." />
        <CardBody>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[160px]">
              <label className="mb-1 block text-sm font-medium text-slate-700">Document type</label>
              <Select value={uploadType} onChange={(e) => setUploadType(e.target.value)}>
                {UPLOAD_TYPES.map((t) => (
                  <option key={t} value={t}>{TYPE_LABELS[t] || t}</option>
                ))}
              </Select>
            </div>
            <label className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium transition
              ${uploading
                ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                : 'border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'}`}>
              {uploading ? 'Uploading…' : 'Choose file & upload'}
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                className="hidden"
                disabled={uploading}
                onChange={handleUpload}
              />
            </label>
          </div>
        </CardBody>
      </Card>

      {/* Document list */}
      <Card>
        <CardHeader title="Uploaded documents" />
        <CardBody>
          {docsLoading ? (
            <SkeletonRow rows={4} />
          ) : docsError ? (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{docsError}</p>
          ) : docs.length === 0 ? (
            <EmptyState
              title="No documents yet"
              description="Upload your first document using the form above."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">File</th>
                    <th className="px-2 py-2 font-medium">Type</th>
                    <th className="px-2 py-2 font-medium">Size</th>
                    <th className="px-2 py-2 font-medium">Uploaded</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {docs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50/60">
                      <td className="px-2 py-2.5 font-medium text-slate-800 max-w-[200px] truncate">
                        {doc.fileName}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">
                        {TYPE_LABELS[doc.type] || doc.type}
                      </td>
                      <td className="px-2 py-2.5 text-slate-500">
                        {doc.fileSize ? formatBytes(doc.fileSize) : '—'}
                      </td>
                      <td className="px-2 py-2.5 text-slate-500">
                        {doc.uploadedAt ? formatDateTime(doc.uploadedAt) : '—'}
                      </td>
                      <td className="px-2 py-2.5">
                        <StatusBadge status={doc.status} />
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={downloading === doc.id}
                          onClick={() => handleDownload(doc)}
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

          {/* Rejection reasons */}
          {docs.filter((d) => d.status === 'REJECTED' && d.rejectionReason).map((doc) => (
            <div key={`rej-${doc.id}`} className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <span className="font-medium">{doc.fileName}</span> was rejected:{' '}
              {doc.rejectionReason}
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
