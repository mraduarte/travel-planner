import { type ActivityStatus, activityStatusLabels } from '@travel/contracts';
import { Badge } from '@/components/ui/badge';

const tones: Record<ActivityStatus, 'neutral' | 'fjord' | 'trail' | 'done'> = {
  WANT_TO_VISIT: 'neutral',
  NEEDS_PLANNING: 'trail',
  PLANNED: 'fjord',
  BOOKED: 'fjord',
  VISITED: 'done',
  CANCELLED: 'done',
};

export function ActivityStatusBadge({ status }: { status: ActivityStatus }) {
  return (
    <Badge tone={tones[status]} className={status === 'CANCELLED' ? 'line-through' : undefined}>
      {activityStatusLabels[status]}
    </Badge>
  );
}
