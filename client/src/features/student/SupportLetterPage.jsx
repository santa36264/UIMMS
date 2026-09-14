import { useEffect, useState } from 'react';
import useStudentPlacement from './useStudentPlacement';
import { getSupportLetter, downloadSupportLetter } from '../supportLetters/api';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastError, toastSuccess } from '../../components/ui/Toast';

/**
 * Support letter (Master Fixation §14). Students on their own placement can
 * view the generated letter (issued by the coordinator) and download the PDF.
 */
export default function SupportLetterPage() {
  const { placement, loading, error } = useStudentPlacement();
  const [letter, setLetter] = useState(null);
  const [letterState, setLetterState] = useState('loading'); // loading | found | none
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!placement) {
      setLetter(null);
      setLetterState('none');
      return;
    }
    let cancelled = false;
    setLetterState('loading');
    getSupportLetter(placement.id)
      .then((data) => {
        if (cancelled) return;
        setLetter(data);
        setLetterState('found');
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.response?.status === 404) {
          setLetter(null);
          setLetterState('none');
        } else {
          setLetter(null);
          setLetterState('none');
        }
      });
    return () => { cancelled = true; };
  }, [placement]);

  const download = async () => {
    if (!placement) return;
    setDownloading(true);
    try {
      await downloadSupportLetter(placement.id);
      toastSuccess('Support letter downloaded');
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  if (loading || letterState === 'loading') {
    return (
      <div>
        <PageHeader title="Support letter" subtitle="Your official university placement letter." />
        <Card><CardBody><SkeletonRow rows={5} /></CardBody></Card>
      </div>
    );
  }

  if (!placement || error) {
    return (
      <div>
        <PageHeader title="Support letter" subtitle="Your official university placement letter." />
        <EmptyState title="No placement yet" description="A support letter is generated once your placement is approved." />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Support letter" subtitle="Your official university placement letter." />

      {letterState === 'none' ? (
        <EmptyState
          title="No support letter yet"
          description="Your coordinator generates the support letter once your placement is approved. Check back after approval."
        />
      ) : (
        <Card className="max-w-2xl">
          <CardHeader
            title={letter?.letterNumber || 'Support letter'}
            subtitle={`Issue date ${formatDate(letter?.issueDate)}`}
            action={letter && <Badge tone="green">{letter.status || 'GENERATED'}</Badge>}
          />
          <CardBody className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Organization</p>
                <p className="font-medium text-slate-800">{placement.organization?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Department</p>
                <p className="text-slate-800">{letter?.placement?.department?.name || placement.department?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Placement period</p>
                <p className="text-slate-800">
                  {formatDate(placement.startDate)} – {formatDate(placement.expectedEndDate)}
                </p>
              </div>
            </div>

            {letter?.status === 'PDF_FAILED' ? (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
                The letter was issued but the PDF is not yet available. Please ask your coordinator to regenerate it.
              </p>
            ) : (
              <Button onClick={download} loading={downloading}>
                Download PDF
              </Button>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}