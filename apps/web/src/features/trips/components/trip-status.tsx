import { type TripStatus, tripStatusLabels } from '@travel/contracts';
import { Badge } from '@/components/ui/badge';

const tone: Record<TripStatus, 'neutral' | 'fjord' | 'trail' | 'done'> = {
  PLANNING: 'neutral',
  CONFIRMED: 'fjord',
  IN_PROGRESS: 'trail',
  COMPLETED: 'done',
};

export function TripStatusBadge({ status }: { status: TripStatus }) {
  return <Badge tone={tone[status]}>{tripStatusLabels[status]}</Badge>;
}
