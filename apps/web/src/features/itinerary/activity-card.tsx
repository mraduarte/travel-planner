import type { Activity, PlaceCategory } from '@travel/contracts';
import { AlertTriangle, Copy, MoreHorizontal, Pencil, Ticket, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CategoryIcon } from '@/features/places/category-icon';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import { ActivityStatusBadge } from './status';

export interface ActivityActions {
  onEdit: (a: Activity) => void;
  onDuplicate: (a: Activity) => void;
  onRemove: (a: Activity) => void;
}

export function timeRange(a: Pick<Activity, 'startTime' | 'endTime'>): string | null {
  if (!a.startTime) return null;
  return a.endTime ? `${a.startTime}–${a.endTime}` : a.startTime;
}

/** Linha de atividade usada na lista e na linha do tempo. */
export function ActivityCard({
  activity,
  category,
  handle,
  warning,
  actions,
  className,
  compact = false,
}: {
  /** Para colunas estreitas: horário acima do nome e sem selo de status. */
  compact?: boolean;
  activity: Activity;
  category?: PlaceCategory;
  handle?: ReactNode;
  warning?: boolean;
  actions: ActivityActions;
  className?: string;
}) {
  const price =
    activity.price && activity.currency ? formatMoney(activity.price, activity.currency) : null;
  const cancelled = activity.status === 'CANCELLED';
  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-[var(--radius-control)] border border-contour bg-white py-2 pl-1 pr-2',
        warning && 'border-trail',
        cancelled && 'opacity-60',
        className,
      )}
    >
      {handle}
      {compact ? null : (
        <span className="w-[92px] shrink-0 text-[13px] font-semibold tabular-nums text-fjord">
          {timeRange(activity) ?? <span className="font-normal text-ink-soft">Sem horário</span>}
        </span>
      )}
      {category ? <CategoryIcon icon={category.icon} color={category.color} size="sm" /> : null}
      <button
        type="button"
        onClick={() => actions.onEdit(activity)}
        className="min-w-0 flex-1 text-left"
      >
        {compact && activity.startTime ? (
          <span className="block text-[12px] font-semibold tabular-nums text-fjord">
            {timeRange(activity)}
          </span>
        ) : null}
        <span className={cn('block truncate font-medium', cancelled && 'line-through')}>
          {activity.name}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-soft">
          {price ? <span>{price}</span> : null}
          {activity.requiresBooking && activity.status !== 'BOOKED' ? (
            <span className="inline-flex items-center gap-1 text-trail-700">
              <Ticket className="size-3.5" aria-hidden />
              Reservar
            </span>
          ) : null}
          {warning ? (
            <span className="inline-flex items-center gap-1 text-trail-700">
              <AlertTriangle className="size-3.5" aria-hidden />
              Conflito
            </span>
          ) : null}
        </span>
      </button>
      {compact ? null : (
        <span className="hidden sm:inline-flex">
          <ActivityStatusBadge status={activity.status} />
        </span>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Ações de ${activity.name}`}
          >
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => actions.onEdit(activity)}>
            <Pencil aria-hidden />
            Editar
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => actions.onDuplicate(activity)}>
            <Copy aria-hidden />
            Duplicar
          </DropdownMenuItem>
          <DropdownMenuItem className="text-danger" onSelect={() => actions.onRemove(activity)}>
            <Trash2 aria-hidden />
            Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
