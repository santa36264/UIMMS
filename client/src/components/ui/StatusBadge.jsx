import Badge from './Badge';
import { statusTone } from '../../constants';

export default function StatusBadge({ status }) {
  const tone = statusTone(status) || 'slate';
  return <Badge tone={tone}>{status}</Badge>;
}