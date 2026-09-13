import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listPlacementRequests } from '../placementRequests/api';
import { createPlacementFromRequest } from './api';
import { getOrganization } from '../organizations/api';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { Select, Input } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { CenterSpinner } from '../../components/ui/Spinner';
import { getErrorMessage } from '../../services/api';
import { toastError, toastSuccess } from '../../components/ui/Toast';

export default function CreatePlacementFromRequestPage() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [orgNames, setOrgNames] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState('');
  const [startDate, setStartDate] = useState('');
  const [expectedEndDate, setExpectedEndDate] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError('');
      try {
        const body = await listPlacementRequests({ status: 'APPROVED', limit: 100 });
        const items = body.items || [];
        setRequests(items);
        const nameMap = {};
        await Promise.all(
          items.map(async (r) => {
            if (!r.organizationId) return;
            try {
              const org = await getOrganization(r.organizationId);
              nameMap[r.organizationId] = org?.name || '—';
            } catch {
              nameMap[r.organizationId] = '—';
            }
          })
        );
        setOrgNames(nameMap);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const create = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const created = await createPlacementFromRequest({
        placementRequestId: selected,
        startDate: startDate || undefined,
        expectedEndDate: expectedEndDate || undefined,
      });
      toastSuccess('Placement created');
      navigate(`/placements/${created.id}`);
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <CenterSpinner message="Loading approved requests…" />;

  return (
    <div className="max-w-2xl">
      <PageHeader backTo={() => navigate('/placements')} title="Create placement from request" subtitle="Convert an approved placement request into a placement." />

      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <Card>
        <CardHeader title="Approved requests" />
        <CardBody className="space-y-4">
          <Select label="Approved placement request" required value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">Select a request</option>
            {requests.map((r) => (
              <option key={r.id} value={r.id}>
                {orgNames[r.organizationId] || r.id.slice(0, 8)} · {r.reviewedAt ? new Date(r.reviewedAt).toLocaleDateString() : ''}
              </option>
            ))}
          </Select>

          {requests.length === 0 && (
            <p className="text-sm text-slate-500">No approved placement requests are available.</p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              type="date"
              label="Start date (optional)"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <Input
              type="date"
              label="Expected end date (optional)"
              value={expectedEndDate}
              onChange={(e) => setExpectedEndDate(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2">
            <Button onClick={create} disabled={!selected} loading={busy}>
              Create placement
            </Button>
            {selected && requests.find((r) => r.id === selected) && (
              <StatusBadge status="APPROVED" />
            )}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}