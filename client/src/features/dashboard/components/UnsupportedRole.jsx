import PageHeader from '../../../components/ui/PageHeader';
import { EmptyState } from '../../../components/ui/EmptyState';

/** Safe fallback when the authenticated account has no supported dashboard. */
export default function UnsupportedRole({ role, roles = [] }) {
  const roleList = roles.filter(Boolean).join(', ') || 'none';

  return (
    <div>
      <PageHeader
        title="Dashboard unavailable"
        subtitle="This dashboard does not apply to the currently selected role."
      />
      <EmptyState
        title="No dashboard for this role"
        description={
          role
            ? `The role “${role}” has no dashboard composition. Available roles: ${roleList}.`
            : `No usable role was returned for this account (roles: ${roleList}).`
        }
      />
    </div>
  );
}
