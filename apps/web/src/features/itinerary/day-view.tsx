import {
  type Activity,
  activityWindow,
  findDayIssues,
  formatMinutes,
  type ItineraryDay,
  type PlaceCategory,
  type TripDetail,
} from '@travel/contracts';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Footprints,
  Heart,
  Plus,
  Route,
} from 'lucide-react';
import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { CategoryIcon } from '@/features/places/category-icon';
import { cn } from '@/lib/cn';
import { formatDistance } from '@/lib/format';
import { ActivityCard, type ActivityActions, timeRange } from './activity-card';
import { useDayRoute } from './api';
import { cityNames, dayLabel } from './days';

const HOUR_PX = 56;

interface DayViewProps {
  trip: TripDetail;
  days: ItineraryDay[];
  dayIndex: number;
  onDayChange: (index: number) => void;
  activities: Activity[];
  categories: PlaceCategory[];
  actions: ActivityActions;
  onAdd: (dayIndex: number) => void;
  onWishlist: (day: ItineraryDay) => void;
}

/** Linha do tempo de um dia, com deslocamentos calculados pela rota real quando disponível. */
export function DayView({
  trip,
  days,
  dayIndex,
  onDayChange,
  activities,
  categories,
  actions,
  onAdd,
  onWishlist,
}: DayViewProps) {
  const day = days[Math.min(dayIndex, days.length - 1)];
  const list = useMemo(
    () => (day ? activities.filter((a) => a.dayIndex === day.index) : []),
    [activities, day],
  );
  const byCategory = new Map(categories.map((c) => [c.id, c]));

  // Pontos na ordem do roteiro, ignorando canceladas e atividades sem localização.
  const located = list.filter((a) => a.status !== 'CANCELLED' && a.lat !== null && a.lng !== null);
  const route = useDayRoute(located.map((a) => ({ lat: a.lat!, lng: a.lng! })));
  const legByPair = new Map<string, { minutes: number; meters: number }>();
  located.slice(1).forEach((b, i) => {
    const leg = route.data?.legs[i];
    if (leg) legByPair.set(`${located[i]!.id}>${b.id}`, leg);
  });

  const issues = findDayIssues(
    list,
    (i, j) => legByPair.get(`${list[i]!.id}>${list[j]!.id}`)?.minutes ?? null,
  );
  const fallbackIssues = route.data ? [] : findDayIssues(list);
  const allIssues = route.data ? issues : fallbackIssues;
  const flagged = new Set(allIssues.flatMap((i) => i.activityIds));

  if (!day) {
    return (
      <EmptyState icon={Route} title="A viagem ainda não tem dias">
        Defina as datas ou a quantidade de dias da viagem para montar o dia a dia.
      </EmptyState>
    );
  }

  const timed = list
    .map((a) => ({ a, w: activityWindow(a) }))
    .filter((x): x is { a: Activity; w: { start: number; end: number | null } } => x.w !== null);
  const untimed = list.filter((a) => !a.startTime);
  const firstHour = Math.min(7, ...timed.map((t) => Math.floor(t.w.start / 60)));
  const lastHour = Math.max(22, ...timed.map((t) => Math.ceil((t.w.end ?? t.w.start + 60) / 60)));
  const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i);
  const top = (minutes: number) => ((minutes - firstHour * 60) / 60) * HOUR_PX;

  const totalLegs = route.data?.legs.reduce((sum, l) => sum + l.minutes, 0) ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="icon"
          aria-label="Dia anterior"
          disabled={day.index === 0}
          onClick={() => onDayChange(day.index - 1)}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <div className="w-60">
          <Select
            aria-label="Escolher dia"
            value={day.index}
            onChange={(e) => onDayChange(Number(e.target.value))}
          >
            {days.map((d) => (
              <option key={d.index} value={d.index}>
                {dayLabel(d)}
              </option>
            ))}
          </Select>
        </div>
        <Button
          variant="secondary"
          size="icon"
          aria-label="Próximo dia"
          disabled={day.index >= days.length - 1}
          onClick={() => onDayChange(day.index + 1)}
        >
          <ChevronRight aria-hidden />
        </Button>
        {day.cityIds.length > 0 ? (
          <span className="text-ink-soft">{cityNames(trip, day.cityIds)}</span>
        ) : null}
        {day.outsideTrip ? <Badge tone="trail">Fora das datas da viagem</Badge> : null}
        <span className="ml-auto flex gap-1">
          <Button variant="secondary" size="sm" onClick={() => onWishlist(day)}>
            <Heart aria-hidden />
            Da wishlist
          </Button>
          <Button size="sm" onClick={() => onAdd(day.index)}>
            <Plus aria-hidden />
            Atividade
          </Button>
        </span>
      </div>

      {allIssues.length > 0 ? (
        <ul
          className="space-y-1 rounded-[var(--radius-control)] bg-trail/15 px-3 py-2 text-sm text-trail-700"
          role="status"
        >
          {allIssues.map((issue) => (
            <li key={issue.kind + issue.activityIds.join()} className="flex gap-1.5">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {issue.message}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div
          className="relative rounded-[var(--radius-panel)] border border-contour bg-white"
          aria-label="Linha do tempo"
        >
          <ol style={{ height: hours.length * HOUR_PX }} className="relative">
            {hours.map((h) => (
              <li
                key={h}
                className="absolute inset-x-0 border-t border-contour/70 pl-3 text-[12px] tabular-nums text-ink-soft"
                style={{ top: top(h * 60) }}
              >
                {String(h).padStart(2, '0')}:00
              </li>
            ))}
          </ol>
          <ul className="absolute inset-y-0 left-16 right-3">
            {timed.map(({ a, w }) => {
              const category = a.categoryId ? byCategory.get(a.categoryId) : undefined;
              const height = Math.max(36, (((w.end ?? w.start + 45) - w.start) / 60) * HOUR_PX - 4);
              return (
                <li
                  key={a.id}
                  className="absolute inset-x-0"
                  style={{ top: top(w.start) + 2, height }}
                >
                  <button
                    type="button"
                    onClick={() => actions.onEdit(a)}
                    className={cn(
                      'flex h-full w-full items-start gap-2 overflow-hidden rounded-[var(--radius-control)] border-l-4 bg-fjord-100 px-2.5 py-1.5 text-left hover:bg-fjord-100/70',
                      flagged.has(a.id) ? 'border-trail bg-[#fcf0d6]' : 'border-fjord',
                      a.status === 'CANCELLED' && 'opacity-50 line-through',
                      !w.end && 'border-dashed',
                    )}
                  >
                    {category && height >= 50 ? (
                      <CategoryIcon icon={category.icon} color={category.color} size="sm" />
                    ) : null}
                    <span className={cn('min-w-0', height < 50 && 'flex items-baseline gap-2')}>
                      <span className="block truncate text-sm font-semibold">{a.name}</span>
                      <span className="block shrink-0 text-[12px] tabular-nums text-ink-soft">
                        {timeRange(a)}
                        {!w.end ? ', sem término' : ''}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <aside className="space-y-5">
          <section>
            <h3 className="font-semibold">Ordem do dia</h3>
            {list.length === 0 ? (
              <p className="mt-2 text-sm text-ink-soft">Nenhuma atividade neste dia ainda.</p>
            ) : (
              <ol className="mt-2 space-y-1">
                {list.map((a) => {
                  const next = located[located.findIndex((l) => l.id === a.id) + 1];
                  const leg = next ? legByPair.get(`${a.id}>${next.id}`) : undefined;
                  return (
                    <li key={a.id}>
                      <ActivityCard
                        activity={a}
                        category={a.categoryId ? byCategory.get(a.categoryId) : undefined}
                        warning={flagged.has(a.id)}
                        actions={actions}
                        className="pl-2"
                        compact
                      />
                      {leg ? (
                        <p className="flex items-center gap-1.5 py-1 pl-3 text-[12px] text-ink-soft">
                          <Footprints className="size-3.5" aria-hidden />
                          {formatMinutes(leg.minutes)} a pé até {next!.name},{' '}
                          {formatDistance(leg.meters)}
                          {route.data?.source === 'estimate' ? ' (estimativa)' : ''}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
          {located.length >= 2 ? (
            <p className="text-[13px] text-ink-soft">
              {route.isPending
                ? 'Calculando deslocamentos...'
                : route.data
                  ? `${formatMinutes(totalLegs)} de caminhada no total. ${
                      route.data.source === 'osrm'
                        ? 'Rota calculada pelo OSRM com dados do OpenStreetMap.'
                        : 'Estimativa em linha reta: o serviço de rotas não respondeu.'
                    }`
                  : 'Não foi possível calcular os deslocamentos agora.'}
            </p>
          ) : null}
          {untimed.length > 0 ? (
            <p className="text-[13px] text-ink-soft">
              {untimed.length === 1 ? 'Uma atividade está' : `${untimed.length} atividades estão`}{' '}
              sem horário e não aparecem na linha do tempo.
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
