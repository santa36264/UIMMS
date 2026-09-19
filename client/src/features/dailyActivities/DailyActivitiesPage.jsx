import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getDailyActivities } from './api';
import { useAuthStore } from '../../stores/authStore';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import { CenterSpinner } from '../../components/ui/Spinner';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { getErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/format';

/**
 * Read-only view of daily activities for supervisors/managers.
 * Shows activities filtered by their scope (organization, department, or assignments).
 */
export default function DailyActivitiesPage() {
  const user = useAuthStore((s) => s.user);
  const [searchParams, setSearchParams] = useSearchParams();
  
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({
    placementId: searchParams.get('placementId') || '',
  });

  useEffect(() => {
    loadActivities();
  }, [filters.placementId]);

  async function loadActivities() {
    setLoading(true);
    setError('');
    try {
      const params = { status: 'SUBMITTED' };
      if (filters.placementId) params.placementId = filters.placementId;
      
      const result = await getDailyActivities(params);
      setData(result.items || []);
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

  if (loading) return <CenterSpinner />;
  if (error) return <ErrorState message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />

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
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-semibold text-slate-900">
                        {formatDate(activity.activityDate)}
                      </h3>
                      {activity.weekNumber && (
                        <span className="text-sm text-slate-500">Week {activity.weekNumber}</span>
                      )}
                    </div>
                    <p className="text-sm text-slate-600 mt-1">
                      {activity.placement?.student?.user?.firstName}{' '}
                      {activity.placement?.student?.user?.lastName}
                      {' - '}
                      {activity.placement?.student?.studentId}
                    </p>
                    <p className="text-sm text-slate-500">
                      {activity.placement?.organization?.name}
                    </p>
                  </div>
                  <StatusBadge
                    status={activity.status}
                    variant={
                      activity.status === 'DRAFT'
                        ? 'warning'
                        : activity.status === 'SUBMITTED'
                        ? 'info'
                        : 'success'
                    }
                  />
                </div>
              </CardHeader>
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
    </div>
  );
}
