import Badge from './Badge';
import { humanizeStatus, statusTone } from '../../constants';

/**
 * Status badge. Raw enum text stays available to assistive tech and on hover,
 * while the visible label is humanized (`UNDER_REVIEW` → `Under review`).
 */
export default function StatusBadge({ status, label, tooltip, tone, className = '', ...rest }) {
  const raw = status === undefined || status === null ? '' : String(status);
  const display = label || humanizeStatus(raw);
  const resolvedTone = tone || statusTone(status) || 'slate';
  const rawHint = tooltip || (raw && raw !== display ? `Status: ${raw}` : undefined);

  return (
    <Badge
      tone={resolvedTone}
      className={className}
      title={rawHint}
      aria-label={raw && raw !== display ? `${display} (${raw})` : display}
      {...rest}
    >
      {display}
    </Badge>
  );
}
