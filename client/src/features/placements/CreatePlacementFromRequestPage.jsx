import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listPlacementRequests } from '../placementRequests/api';
import { createPlacementFromRequest } from './api';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { Input } from '../../components/ui/Form';
import SearchablePicker from '../../components/ui/SearchablePicker';
import StatusBadge from '../../components/ui/StatusBadge';
import { getErrorMessage } from '../../services/api';
import { toastError, toastSuccess } from '../../components/ui/Toast';

function requestLabel(r) {
  const org     = r.organization?.name || '—';
  const student = r.student?.user
    ? `${r.student.user.firstName} ${r.student.user.lastName}`
    : null;
  const dept    = r.requestedDepartment?.name || r.student?.department?.name || null;
  const date    = r.submittedAt ? new Date(r.submittedAt).toLocaleDateString() : '';
  return [student, org, dept, date].filter(Boolean).join(' · ');
}

export default function CreatePlacementFromRequestPage() {
  const navigate = useNavigate();
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [startDate, setStartDate] = useState('');
  const [expectedEndDate, setExpectedEndDate] = useState('');
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!selectedRequest) return;
    setBusy(true);
    try {
      const created = await createPlacementFromRequest({
        placementRequestId: selectedRequest.id,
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

  return (
    <div className="max-w-2xl space-y-4">
      <PageHeader
        backTo={() => navigate('/placements')}
        title="Create placement from request"
        subtitle="Select an approved request, confirm the placement dates and create the placement record."
      />

      <Card>
        <CardHeader
          title="Approved requests"
          subtitle="Only approved requests are available for conversion."
        />
        <CardBody className="space-y-4">
          <SearchablePicker
            label="Approved placement request"
            name="approved-request"
            value={selectedRequest?.id || ''}
            onChange={(id, item) => setSelectedRequest(id ? item : null)}
            fetcher={(p) => listPlacementRequests(p)}
            baseParams={{ status: 'APPROVED' }}
            getLabel={requestLabel}
            placeholder="Search student, organization or department…"
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              type="date"
              label="Start date (optional)"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              hint="Optional. Confirm the start date with the organization."
            />
            <Input
              type="date"
              label="Expected end date (optional)"
              value={expectedEndDate}
              onChange={(e) => setExpectedEndDate(e.target.value)}
              hint="Optional. Confirm the expected end date with the organization."
            />
          </div>

          <div className="flex items-center gap-2">
            <Button onClick={create} disabled={!selectedRequest} loading={busy}>
              Create placement
            </Button>
            {selectedRequest && <StatusBadge status="APPROVED" />}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}