import { useEffect, useState } from 'react';
import { getDailyActivities, approveActivity, returnActivity } from './api';
import { useAuthStore } from '../../stores/authStore';
import useUniversalFilters from '../../hooks/useUniversalFilters';
import UniversalFilterBar from '../../components/filters/UniversalFilterBar';
import { getFilterOptions } from '../../services/periodService';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody } from '../../components/ui/Card';
import { CenterSpinner } from '../../components/ui/Spinner';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import Button from '../../components/ui/Button';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Select, Textarea } from '../../components/ui/Form';
import { getErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/format';
import { toastSuccess, toastError } from '../../components/ui/Toast';

/**
 * Read-only view of daily activities for supervisors/managers.
 * Shows activities filtered by their scope (organization, department, or assignments).
 */
export default function DailyActivitiesPage() {
  const user = useAuthStore((s) => s.user);
  
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnReason, setReturnReason] = useState('');
  
  // Filter options (periods, academic years, departments)
  const [filterOptions, setFilterOptions] = useState({
    periods: [],
    academicYears: [],
    departments: []
  });

  // Universal filters with smart defaults
  const {
    filters,
    setFilter,
    clearFilter,
    resetFilters,
    hasActiveFilters,
    applyQuickFilter
  } = useUniversalFilters({
    defaultFilters: {
      status: 'SUBMITTED', // Default to submitted for supervisors
      period: 'current', // Always default to current period
      placementStatus: 'active'
    },
    enableDepartmentFilter: true
  });

  const canReview = user?.roles?.some(r => ['COMPANY_SUPERVISOR', 'COORDINATOR', 'HOD'].includes(r));

  // Load filter options on mount
  useEffect(() => {
    getFilterOptions().then(setFilterOptions);
  }, []);

  // Load activities when filters change
  useEffect(() => {
    loadActivities();
  }, [filters]);

  async function loadActivities() {
    setLoading(true);
    setError('');
    try {
      // Build API params from filters
      const params = {};
      
      // Period filter (most important)
      if (filters.period && filters.period !== 'current') {
        params.periodId = filters.period;
      }
      // Note: 'current' is handled by backend as default
      
      if (filters.department) params.departmentId = filters.department;
      if (filters.status) params.status = filters.status;
      if (filters.season) params.season = filters.season;
      if (filters.organization) params.organizationId = filters.organization;
      if (filters.weekNumber) params.weekNumber = filters.weekNumber;
      if (filters.dateFrom) params.dateFrom = filters.dateFrom;
      if (filters.dateTo) params.dateTo = filters.dateTo;
      if (filters.showOverdue) params.isOverdue = true;
      if (filters.placementId) params.placementId = filters.placementId;
      
      const result = await getDailyActivities(params);
      setData(result || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  const title = user?.roles.includes('COMPANY_SUPERVISOR')
    ? 'Student Daily Activities'
    : user?.roles.includes('ACADEMIC_SUPERVISOR')
    ? 'Daily Activities - My Students'
    : 'Daily Activities';

  const description = user?.roles.includes('COMPANY_SUPERVISOR')
    ? 'View daily activity logs from your organization\'s students.'
    : user?.roles.includes('ACADEMIC_SUPERVISOR')
    ? 'View daily activity logs from students you supervise.'
    : 'View daily activity logs from students.';

  const doApprove = async (activity) => {
    setBusy(true);
    try {
      await approveActivity(activity.id);
      toastSuccess('Activity approved');
      loadActivities();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const doReturn = async () => {
    if (!returnReason.trim()) return;
    setBusy(true);
    try {
      await returnActivity(returnTarget.id, returnReason);
      toastSuccess('Activity returned for revision');
      setReturnTarget(null);
      setReturnReason('');
      loadActivities();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <CenterSpinner />;
  if (error) return <ErrorState message={error} />;

  // Quick filter stats (for buttons)
  const overdueCount = data.filter(a => a.isOverdue).length;
  const returnedCount = data.filter(a => a.status === 'RETURNED').length;

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />

      {/* Universal Filter Bar */}
      <UniversalFilterBar
        filters={filters}
        setFilter={setFilter}
        clearFilter={clearFilter}
        resetFilters={resetFilters}
        hasActiveFilters={hasActiveFilters}
        periods={filterOptions.periods}
        academicYears={filterOptions.academicYears}
        departments={filterOptions.departments}
        statusOptions={[
          { value: 'DRAFT', label: 'Draft' },
          { value: 'SUBMITTED', label: 'Submitted' },
          { value: 'APPROVED', label: 'Approved' },
          { value: 'RETURNED', label: 'Returned' }
        ]}
        showPeriodFilter={true}
        showAcademicYearFilter={true}
        showDepartmentFilter={true}
        showSeasonFilter={true}
        loading={loading}
      >
        {/* Additional filters specific to daily activities */}
        <Select
          label="Week Number"
          value={filters.weekNumber || ''}
          onChange={(e) => setFilter('weekNumber', e.target.value)}
          className="w-32"
        >
          <option value="">All Weeks</option>
          {[...Array(16)].map((_, i) => (
            <option key={i + 1} value={i + 1}>Week {i + 1}</option>
          ))}
        </Select>
      </UniversalFilterBar>

      {/* Quick Action Buttons */}
      {canReview && (
        <div className="flex gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => applyQuickFilter('overdue')}
            disabled={loading}
          >
            🔴 Overdue ({overdueCount})
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => applyQuickFilter('submitted-today')}
            disabled={loading}
          >
            🆕 Submitted Today
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => applyQuickFilter('returned-not-revised')}
            disabled={loading}
          >
            ⏰ Returned ({returnedCount})
          </Button>
        </div>
      )}

      {data.length === 0 ? (
        <EmptyState
          icon="📖"
          title="No activities yet"
          message="No daily activity logs have been submitted by students in your scope."
        />
      ) : (
        <div className="space-y-4">
          {data.map((activity) => (
            <Card key={activity.id}>
              <div className="border-b border-slate-200 px-6 py-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-semibold text-slate-900">
                        {formatDate(activity.activityDate)}
                      </h3>
                      {activity.weekNumber && (
                        <span className="text-sm text-slate-500">Week {activity.weekNumber}</span>
                      )}
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        activity.status === 'DRAFT' ? 'bg-amber-100 text-amber-800' :
                        activity.status === 'SUBMITTED' ? 'bg-blue-100 text-blue-800' :
                        activity.status === 'APPROVED' ? 'bg-green-100 text-green-800' :
                        activity.status === 'RETURNED' ? 'bg-red-100 text-red-800' :
                        'bg-slate-100 text-slate-800'
                      }`}>
                        {activity.status}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600">
                      {activity.placement?.student?.user?.firstName}{' '}
                      {activity.placement?.student?.user?.lastName}
                      {' - '}
                      {activity.placement?.student?.studentId}
                    </p>
                    <p className="text-sm text-slate-500">
                      {activity.placement?.organization?.name}
                    </p>
                  </div>
                  {canReview && activity.status === 'SUBMITTED' && (
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => doApprove(activity)} loading={busy}>
                        Approve
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => { setReturnTarget(activity); setReturnReason(''); }}>
                        Return
                      </Button>
                    </div>
                  )}
                </div>
              </div>
              <CardBody>
                <div className="prose prose-sm max-w-none">
                  <div className="mb-4">
                    <h4 className="text-sm font-semibold text-slate-900 mb-2">Activities Performed</h4>
                    <p className="text-slate-700 whitespace-pre-wrap">{activity.activities}</p>
                  </div>
                  
                  {activity.skillsCompetencies && (
                    <div className="mb-4">
                      <h4 className="text-sm font-semibold text-slate-900 mb-2">Skills & Competencies</h4>
                      <p className="text-slate-700 whitespace-pre-wrap">{activity.skillsCompetencies}</p>
                    </div>
                  )}
                  
                  {activity.challenges && (
                    <div className="mb-4">
                      <h4 className="text-sm font-semibold text-slate-900 mb-2">Challenges</h4>
                      <p className="text-slate-700 whitespace-pre-wrap">{activity.challenges}</p>
                    </div>
                  )}
                  
                  {activity.studentReflection && (
                    <div className="mb-4">
                      <h4 className="text-sm font-semibold text-slate-900 mb-2">Student Reflection</h4>
                      <p className="text-slate-700 whitespace-pre-wrap">{activity.studentReflection}</p>
                    </div>
                  )}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {returnTarget && (
        <ConfirmDialog
          open
          title="Return activity for revision"
          message={<Textarea label="Return reason" required rows={3} value={returnReason} onChange={e => setReturnReason(e.target.value)} placeholder="Explain what needs to be revised…" />}
          confirmLabel="Return"
          onConfirm={doReturn}
          onClose={() => { setReturnTarget(null); setReturnReason(''); }}
          loading={busy}
        />
      )}
    </div>
  );
}
