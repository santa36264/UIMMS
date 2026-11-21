import { useMemo, useState } from 'react';
import { listAuditLogs, downloadAuditLogsCsv } from './api';
import usePagedList from '../../hooks/usePagedList';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import SearchBar from '../../components/ui/SearchBar';
import { Select, Input } from '../../components/ui/Form';
import DataTable from '../../components/tables/DataTable';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastError, toastSuccess } from '../../components/ui/Toast';

/** Actions mirrored from server AuditAction enum (auditService.js). */
const ACTION_OPTIONS = [
  'LOGIN_SUCCESS', 'LOGIN_FAILURE', 'LOGOUT', 'REFRESH_SUCCESS', 'REFRESH_FAILURE',
  'PASSWORD_CHANGE', 'ROLE_CHANGE', 'UNAUTHORIZED_ACCESS', 'TOKEN_REUSE',
  'PLACEMENT_STATUS_CHANGE', 'GRADE_APPROVED', 'SUPERVISOR_REASSIGNED',
  'DOCUMENT_UPLOADED', 'DOCUMENT_ACCESSED', 'DOCUMENT_STATUS_CHANGED',
  'SUPPORT_LETTER_GENERATED', 'ACCOUNT_DEACTIVATED',
  'ORGANIZATION_CREATED', 'ORGANIZATION_UPDATED', 'ORGANIZATION_DEACTIVATED',
  'CONTACT_ADDED', 'CONTACT_UPDATED', 'CONTACT_DEACTIVATED',
  'COMPANY_SUPERVISOR_CREATED', 'COMPANY_SUPERVISOR_UPDATED', 'COMPANY_SUPERVISOR_DEACTIVATED',
  'PLACEMENT_REQUEST_CREATED', 'PLACEMENT_REQUEST_UPDATED', 'PLACEMENT_REQUEST_SUBMITTED',
  'PLACEMENT_REQUEST_CANCELLED', 'PLACEMENT_REQUEST_REVIEW_STARTED',
  'PLACEMENT_REQUEST_APPROVED', 'PLACEMENT_REQUEST_REJECTED',
  'ACCEPTANCE_SUBMITTED', 'ACCEPTANCE_RESUBMITTED', 'ACCEPTANCE_REVIEWED',
  'ACCEPTANCE_VERIFIED', 'ACCEPTANCE_REJECTED',
  'PLACEMENT_ACTIVATED',
  'SUPERVISOR_ASSIGNMENT_PROPOSED', 'SUPERVISOR_ASSIGNMENT_APPROVED',
  'SUPERVISOR_ASSIGNMENT_REJECTED', 'SUPERVISOR_ASSIGNMENT_ADJUSTED',
  'SUPERVISOR_ASSIGNMENT_REASSIGNED', 'SUPERVISOR_ASSIGNMENT_ENDED',
  'SUPERVISOR_ASSIGNMENT_ACTIVATED',
  'HOD_PROFILE_CREATED', 'HOD_PROFILE_UPDATED', 'HOD_PROFILE_DEACTIVATED',
  'EVALUATION_CREATED', 'EVALUATION_UPDATED', 'EVALUATION_SUBMITTED',
  'EVALUATION_REVIEWED', 'EVALUATION_PUBLISHED', 'EVALUATION_SCORE_UPDATED',
  'DEFENSE_SESSION_CREATED', 'DEFENSE_SESSION_UPDATED', 'DEFENSE_STARTED',
  'DEFENSE_COMPLETED', 'DEFENSE_CANCELLED', 'DEFENSE_PANEL_MEMBER_ADDED',
  'DEFENSE_PANEL_MEMBER_REMOVED', 'DEFENSE_SCORE_CREATED', 'DEFENSE_SCORE_UPDATED',
  'FINAL_RESULT_CALCULATED', 'FINAL_RESULT_RECALCULATED',
  'DAILY_ACTIVITY_CREATED', 'DAILY_ACTIVITY_UPDATED', 'DAILY_ACTIVITY_DELETED',
  'WEEKLY_REPORT_CREATED', 'WEEKLY_REPORT_SUBMITTED', 'WEEKLY_REPORT_APPROVED',
  'WEEKLY_REPORT_RETURNED', 'WEEKLY_REPORT_RESUBMITTED',
  'SUPERVISION_VISIT_CREATED', 'SUPERVISION_VISIT_UPDATED',
  'ATTENDANCE_RECORDED', 'ATTENDANCE_UPDATED',
  'NOTIFICATION_READ', 'NOTIFICATION_READ_ALL',
  'USER_PROFILE_UPDATED', 'FINAL_REPORT_SUBMITTED', 'FINAL_REPORT_REVIEWED',
  'EVALUATION_TOKEN_CREATED', 'EVALUATION_TOKEN_USED',
];

/** Entity types seen in audit logs (mirrors auditService usages). */
const ENTITY_TYPE_OPTIONS = [
  'User', 'Placement', 'PlacementRequest', 'Organization', 'CompanySupervisorProfile',
  'HodProfile', 'Document', 'FinalReport', 'FinalResult', 'Evaluation',
  'EvaluationScore', 'SupportLetter', 'SupervisorAssignment', 'DailyActivity',
  'WeeklyReport', 'Attendance', 'AttendanceRecord', 'DefenseSession',
  'SupervisionVisit', 'EvaluationToken', 'GradeConfiguration',
];

function changedSummary(log) {
  const oldVal = log.oldValue && typeof log.oldValue === 'object' ? log.oldValue : (log.oldValue ? JSON.parse(String(log.oldValue)) : null);
  const newVal = log.newValue && typeof log.newValue === 'object' ? log.newValue : (log.newValue ? JSON.parse(String(log.newValue)) : null);
  if (!oldVal && !newVal) return null;
  const keys = {};
  for (const k of Object.keys(newVal || {})) keys[k] = true;
  for (const k of Object.keys(oldVal || {})) keys[k] = true;
  const changed = Object.keys(keys).filter((k) => JSON.stringify(oldVal?.[k]) !== JSON.stringify(newVal?.[k]));
  return changed.length ? `Changed: ${changed.slice(0, 3).join(', ')}${changed.length > 3 ? '…' : ''}` : null;
}

/**
 * Audit log viewer (Master Fixation C5). Read-only; COORDINATOR / HOD.
 * HOD rows are department-scoped server-side.
 */
export default function AuditLogsPage() {
  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listAuditLogs(p),
    { defaultParams: { limit: 20 } }
  );

  const [entityQuery, setEntityQuery] = useState(params.entityType || '');
  const [exporting, setExporting] = useState(false);

  const columns = useMemo(
    () => [
      {
        key: 'actor',
        header: 'Actor',
        render: (log) => (
          <div>
            <span className="font-medium text-slate-800">
              {log.user?.firstName} {log.user?.lastName}
            </span>
            <span className="block text-xs text-slate-400">{log.user?.email || '—'}</span>
          </div>
        ),
      },
      {
        key: 'action',
        header: 'Action',
        render: (log) => <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">{log.action}</span>,
      },
      {
        key: 'entityType',
        header: 'Entity',
        render: (log) => (
          <div>
            <span className="text-slate-700">{log.entityType}</span>
            <span className="block font-mono text-xs text-slate-400">#{log.entityId}</span>
          </div>
        ),
      },
      {
        key: 'change',
        header: 'Change',
        render: (log) => {
          const summary = changedSummary(log);
          return summary ? <span className="text-xs text-slate-500">{summary}</span> : <span className="text-xs text-slate-300">—</span>;
        },
      },
      {
        key: 'ipAddress',
        header: 'IP',
        render: (log) => <span className="text-xs text-slate-500">{log.ipAddress || '—'}</span>,
      },
      {
        key: 'createdAt',
        header: 'Time',
        render: (log) => <span className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(log.createdAt)}</span>,
      },
    ],
    []
  );

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadAuditLogsCsv(params);
      toastSuccess('Audit log CSV downloaded');
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit logs"
        subtitle="Read-only trail of system actions. HOD views are limited to their department; use the filters to narrow results before exporting."
        actions={
          <Button variant="secondary" onClick={exportCsv} loading={exporting}>Export CSV</Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Select
          label="Action"
          className="w-full sm:w-64"
          value={params.action || ''}
          onChange={(e) => setFilter({ action: e.target.value || undefined })}
        >
          <option value="">All actions</option>
          {ACTION_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
        </Select>

        <div className="w-full sm:w-64">
          <SearchBar
            label="Entity type"
            value={entityQuery}
            onChange={setEntityQuery}
            onSearch={(v) => setFilter({ entityType: v || undefined })}
            placeholder="e.g. Placement, Document"
            list="entity-type-options"
          />
          <datalist id="entity-type-options">
            {ENTITY_TYPE_OPTIONS.map((e) => <option key={e} value={e} />)}
          </datalist>
        </div>

        <Input
          label="Actor user ID"
          className="w-full sm:w-64"
          placeholder="Exact user id"
          value={params.userId || ''}
          onChange={(e) => setFilter({ userId: e.target.value || undefined })}
        />
      </div>

      <Card>
        <CardHeader
          title="System activity"
          subtitle={loading ? 'Loading audit logs…' : `${meta.total ?? data.length} event${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
        />
        <CardBody>
          <DataTable
            columns={columns}
            rows={data}
            loading={loading}
            error={error ? getErrorMessage(error) : null}
            onRetry={refresh}
            page={meta.page ?? params.page ?? 1}
            totalPages={meta.totalPages}
            total={meta.total}
            pageSize={params.limit}
            onPageChange={setPage}
            emptyState={{ title: 'No audit logs match your filters', description: 'Try broadening the filters or export the CSV.' }}
          />
        </CardBody>
      </Card>
    </div>
  );
}