import useOrgName from '../../hooks/useOrgName';

export default function OrgNameCell({ organizationId }) {
  const name = useOrgName(organizationId);
  if (!name) return <span className="text-xs text-slate-400">—</span>;
  return <span className="text-sm text-slate-700">{name}</span>;
}

export function PersonName({ person, className = 'text-sm font-medium text-slate-800' }) {
  if (!person) return <span className="text-xs text-slate-400">—</span>;
  return (
    <span className={className}>
      {person.firstName} {person.lastName || ''}
    </span>
  );
}