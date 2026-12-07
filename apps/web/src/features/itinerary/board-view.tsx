import {
  closestCorners,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  type Activity,
  consecutiveTravel,
  findDayIssues,
  formatMinutes,
  type ItineraryDay,
  type PlaceCategory,
  type TransportLeg,
  transportModeLabels,
  type TripDetail,
} from '@travel/contracts';
import {
  AlertTriangle,
  ArrowRightLeft,
  Bus,
  Footprints,
  GripVertical,
  Heart,
  Plus,
} from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { formatDistance, plural } from '@/lib/format';
import { ActivityCard, type ActivityActions, formatPrice } from './activity-card';
import { useActivityMutations } from './api';
import { cityNames, dayLabel } from './days';
import { QuickAdd } from './quick-add';

const NONE = 'none';
const containerId = (dayIndex: number | null) => (dayIndex === null ? NONE : `day-${dayIndex}`);
const dayOf = (container: string) => (container === NONE ? null : Number(container.slice(4)));

type Columns = Record<string, string[]>;

function toColumns(days: ItineraryDay[], activities: Activity[]): Columns {
  const columns: Columns = { [NONE]: [] };
  for (const d of days) columns[containerId(d.index)] = [];
  for (const a of activities) (columns[containerId(a.dayIndex)] ??= []).push(a.id);
  return columns;
}

function SortableActivity({
  id,
  children,
}: {
  id: string;
  children: (handle: ReactNode) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && 'opacity-40')}
    >
      {children(
        <button
          type="button"
          className="grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-md text-ink-soft hover:bg-paper-deep active:cursor-grabbing"
          aria-label="Mover atividade"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" aria-hidden />
        </button>,
      )}
    </li>
  );
}

function DropZone({ id, empty, children }: { id: string; empty: boolean; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <ul
      ref={setNodeRef}
      className={cn(
        'min-h-12 space-y-0 rounded-[var(--radius-control)] transition-colors',
        empty && 'border border-dashed border-contour',
        isOver && empty && 'border-fjord-600 bg-fjord-100/50',
      )}
    >
      {children}
    </ul>
  );
}

interface BoardViewProps {
  trip: TripDetail;
  days: ItineraryDay[];
  activities: Activity[];
  categories: PlaceCategory[];
  actions: ActivityActions;
  onAdd: (dayIndex: number | null) => void;
  onWishlist: (day: ItineraryDay | null) => void;
  onOpenDay: (dayIndex: number) => void;
  /** Trechos de transporte, para mostrar no dia da viagem. */
  legs?: TransportLeg[];
}

/** Lista de dias com arrastar e soltar entre dias e para o grupo "sem data". */
export function BoardView({
  trip,
  days,
  activities,
  categories,
  actions,
  onAdd,
  onWishlist,
  onOpenDay,
  legs = [],
}: BoardViewProps) {
  const m = useActivityMutations(trip.id);
  const byId = useMemo(() => new Map(activities.map((a) => [a.id, a])), [activities]);
  const byCategory = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const [columns, setColumns] = useState<Columns>(() => toColumns(days, activities));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<string | null>(null);

  // Enquanto não há arraste em andamento, a lista segue os dados do servidor.
  useEffect(() => {
    if (!activeId) setColumns(toColumns(days, activities));
  }, [days, activities, activeId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const findContainer = (id: string) =>
    id in columns ? id : Object.keys(columns).find((key) => columns[key]!.includes(id));

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setOrigin(findContainer(String(active.id)) ?? null);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = findContainer(String(active.id));
    const to = findContainer(String(over.id));
    if (!from || !to || from === to) return;
    setColumns((cols) => {
      const target = cols[to]!;
      const overIndex = target.indexOf(String(over.id));
      const index = overIndex >= 0 ? overIndex : target.length;
      return {
        ...cols,
        [from]: cols[from]!.filter((id) => id !== active.id),
        [to]: [...target.slice(0, index), String(active.id), ...target.slice(index)],
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    setActiveId(null);
    const to = over ? findContainer(String(over.id)) : undefined;
    if (!to) {
      setColumns(toColumns(days, activities));
      return;
    }
    let ids = columns[to]!;
    const oldIndex = ids.indexOf(id);
    const newIndex = ids.indexOf(String(over!.id));
    if (oldIndex >= 0 && newIndex >= 0 && oldIndex !== newIndex)
      ids = arrayMove(ids, oldIndex, newIndex);
    const changed = to !== origin || ids.join() !== toColumns(days, activities)[to]!.join();
    setColumns((cols) => ({ ...cols, [to]: ids }));
    if (changed) m.move.mutate({ dayIndex: dayOf(to), ids });
  };

  const renderColumn = (
    container: string,
    header: ReactNode,
    footer?: ReactNode,
    compact = false,
  ) => {
    const ids = columns[container] ?? [];
    const list = ids.map((id) => byId.get(id)).filter((a): a is Activity => Boolean(a));
    const issues = container === NONE ? [] : findDayIssues(list);
    const flagged = new Set(issues.flatMap((i) => i.activityIds));
    const travel = consecutiveTravel(list);
    return (
      <section
        key={container}
        className="rounded-[var(--radius-panel)] border border-contour bg-paper-deep/40 p-3 sm:p-4"
      >
        {header}
        {issues.length > 0 ? (
          <ul className="mb-3 space-y-1 rounded-[var(--radius-control)] bg-trail/15 px-3 py-2 text-[13px] text-trail-700">
            {issues.map((issue) => (
              <li key={issue.kind + issue.activityIds.join()} className="flex gap-1.5">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {issue.message}
              </li>
            ))}
          </ul>
        ) : null}
        <SortableContext id={container} items={ids} strategy={verticalListSortingStrategy}>
          <DropZone id={container} empty={ids.length === 0}>
            {ids.length === 0 ? (
              <li className="px-3 py-3 text-center text-[13px] text-ink-soft">
                Solte atividades aqui
              </li>
            ) : null}
            {list.map((activity, i) => (
              <SortableActivity key={activity.id} id={activity.id}>
                {(handle) => (
                  <>
                    <ActivityCard
                      activity={activity}
                      category={
                        activity.categoryId ? byCategory.get(activity.categoryId) : undefined
                      }
                      handle={handle}
                      warning={flagged.has(activity.id)}
                      actions={actions}
                      compact={compact}
                    />
                    {i < list.length - 1 ? <TravelGap estimate={travel[i] ?? null} /> : null}
                  </>
                )}
              </SortableActivity>
            ))}
          </DropZone>
        </SortableContext>
        {footer}
      </section>
    );
  };

  /** "Ingressos: € 99 no dia, € 50 a pagar" (preço por pessoa × viajantes, por moeda). */
  const costLine = (container: string) => {
    const totals = new Map<string, { all: number; due: number }>();
    for (const id of columns[container] ?? []) {
      const a = byId.get(id);
      if (!a?.price || a.status === 'CANCELLED') continue;
      const currency = a.currency ?? trip.currency;
      const t = totals.get(currency) ?? { all: 0, due: 0 };
      const value = Number(a.price) * trip.travelers;
      t.all += value;
      if (!a.paid) t.due += value;
      totals.set(currency, t);
    }
    if (totals.size === 0) return null;
    const parts = [...totals.entries()].map(([currency, t]) => {
      const all = formatPrice(t.all.toFixed(2), currency);
      return t.due > 0
        ? `${all}, ${formatPrice(t.due.toFixed(2), currency)} a pagar`
        : `${all}, tudo pago`;
    });
    return (
      <p className="w-full text-[13px] text-ink-soft">
        Ingressos e passeios do dia: {parts.join('; ')}
        {trip.travelers > 1 ? ` (${trip.travelers} pessoas)` : ''}
      </p>
    );
  };

  const legLine = (date: string | null) => {
    if (!date) return null;
    const today = legs.filter((l) => l.date === date);
    if (today.length === 0) return null;
    return (
      <ul className="w-full space-y-0.5 text-[13px]">
        {today.map((leg) => {
          const option = leg.options.find((o) => o.id === leg.selectedOptionId);
          return (
            <li key={leg.id}>
              <Link
                to="../transportes"
                className="inline-flex items-center gap-1.5 text-fjord hover:underline"
              >
                <ArrowRightLeft className="size-3.5" aria-hidden />
                {option
                  ? `${transportModeLabels[option.mode]}${option.departureTime ? ` às ${option.departureTime}` : ''}, ${leg.fromName} para ${leg.toName}${option.paid ? ' (pago)' : ''}`
                  : `${leg.fromName} para ${leg.toName}: transporte a escolher`}
              </Link>
            </li>
          );
        })}
      </ul>
    );
  };

  const active = activeId ? byId.get(activeId) : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        setColumns(toColumns(days, activities));
      }}
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="space-y-4">
          {days.map((day) =>
            renderColumn(
              containerId(day.index),
              <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                <button type="button" onClick={() => onOpenDay(day.index)} className="text-left">
                  <h3 className="text-lg font-semibold hover:text-fjord">{dayLabel(day)}</h3>
                </button>
                {day.cityIds.length > 0 ? (
                  <span className="text-sm text-ink-soft">{cityNames(trip, day.cityIds)}</span>
                ) : null}
                {day.outsideTrip ? <Badge tone="trail">Fora das datas da viagem</Badge> : null}
                <span className="ml-auto flex gap-1">
                  <Button variant="ghost" size="sm" onClick={() => onWishlist(day)}>
                    <Heart aria-hidden />
                    Da wishlist
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => onAdd(day.index)}>
                    <Plus aria-hidden />
                    Atividade
                  </Button>
                </span>
                {legLine(day.date)}
                {costLine(containerId(day.index))}
              </header>,
            ),
          )}
        </div>
        {/* No celular, a lista do que quero fazer vem antes dos dias. */}
        <div className="order-first lg:sticky lg:top-4 lg:order-none">
          {renderColumn(
            NONE,
            <header className="mb-3 space-y-3">
              <div>
                <h3 className="text-lg font-semibold">Quero fazer</h3>
                <p className="text-[13px] text-ink-soft">
                  {plural(columns[NONE]?.length ?? 0, 'atividade', 'atividades')} sem dia. Arraste
                  para um dia ou use Montar roteiro.
                </p>
              </div>
              <QuickAdd trip={trip} />
            </header>,
            <div className="mt-3 flex gap-1">
              <Button variant="ghost" size="sm" onClick={() => onWishlist(null)}>
                <Heart aria-hidden />
                Da wishlist
              </Button>
              <Button variant="ghost" size="sm" onClick={() => onAdd(null)}>
                <Plus aria-hidden />
                Atividade
              </Button>
            </div>,
            true,
          )}
        </div>
      </div>
      <DragOverlay>
        {active ? (
          <ActivityCard
            activity={active}
            category={active.categoryId ? byCategory.get(active.categoryId) : undefined}
            actions={actions}
            handle={
              <span className="grid size-8 place-items-center text-ink-soft">
                <GripVertical className="size-4" />
              </span>
            }
            className="shadow-lg"
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function TravelGap({ estimate }: { estimate: ReturnType<typeof consecutiveTravel>[number] }) {
  if (!estimate) return <div className="h-2" aria-hidden />;
  const Icon = estimate.mode === 'walk' ? Footprints : Bus;
  return (
    <p className="flex items-center gap-1.5 py-1 pl-[46px] text-[12px] text-ink-soft">
      <Icon className="size-3.5" aria-hidden />
      Cerca de {formatMinutes(estimate.minutes)}{' '}
      {estimate.mode === 'walk' ? 'a pé' : 'de transporte'}, {formatDistance(estimate.meters)}
      <span className="text-ink-soft/70">(estimativa)</span>
    </p>
  );
}
