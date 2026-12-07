import { type Activity, buildItineraryDays, type ItineraryDay } from '@travel/contracts';
import { CalendarDays, ListOrdered, Plus, Rows3, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { QueryError } from '@/components/ui/query-error';
import { Skeleton } from '@/components/ui/skeleton';
import { useCategories } from '@/features/places/api';
import { useTransport } from '@/features/transport/api';
import { useTripContext } from '@/features/trips/trip-layout';
import { cn } from '@/lib/cn';
import { ActivityDialog } from './activity-dialog';
import type { ActivityActions } from './activity-card';
import { useActivities, useActivityMutations } from './api';
import { BoardView } from './board-view';
import { CalendarView } from './calendar-view';
import { DayView } from './day-view';
import { PlanDialog } from './plan-dialog';
import { WishlistPicker } from './wishlist-picker';

const views = [
  { id: 'lista', label: 'Lista', icon: ListOrdered },
  { id: 'dia', label: 'Dia a dia', icon: Rows3 },
  { id: 'calendario', label: 'Calendário', icon: CalendarDays },
] as const;
type View = (typeof views)[number]['id'];

export function ItineraryPage() {
  const { trip } = useTripContext();
  const activities = useActivities(trip.id);
  const categories = useCategories();
  const m = useActivityMutations(trip.id);
  const legs = useTransport(trip.id).data;
  const [params, setParams] = useSearchParams();
  const view = (views.find((v) => v.id === params.get('ver'))?.id ?? 'lista') as View;
  const dayIndex = Math.max(0, Number(params.get('dia') ?? 0) || 0);

  const [dialog, setDialog] = useState<{ activity: Activity | null; day: number | null } | null>(
    null,
  );
  const [wishlistDay, setWishlistDay] = useState<ItineraryDay | null | undefined>(undefined);
  const [removing, setRemoving] = useState<Activity | null>(null);
  const [planning, setPlanning] = useState(false);

  const list = activities.data ?? [];
  const days = useMemo(() => buildItineraryDays(trip, list), [trip, list]);

  const go = (next: View, day?: number) =>
    setParams(
      (p) => {
        p.set('ver', next);
        if (day !== undefined) p.set('dia', String(day));
        return p;
      },
      { replace: next === view },
    );

  const actions: ActivityActions = {
    onEdit: (activity) => setDialog({ activity, day: activity.dayIndex }),
    onDuplicate: (activity) =>
      m.duplicate.mutate(activity.id, { onSuccess: () => toast.success('Atividade duplicada.') }),
    onRemove: setRemoving,
    onTogglePaid: (activity) =>
      activity.paid
        ? m.unpay.mutate(activity.id, {
            onSuccess: () => toast.success('Pagamento desfeito. A despesa saiu do orçamento.'),
          })
        : m.pay.mutate(activity.id, {
            onSuccess: () =>
              toast.success(
                `${activity.name} marcado como pago. A despesa foi lançada no Orçamento.`,
              ),
          }),
  };

  if (activities.isError)
    return <QueryError error={activities.error} onRetry={() => activities.refetch()} />;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div
          role="tablist"
          aria-label="Visualização do roteiro"
          className="inline-flex rounded-[var(--radius-control)] border border-contour bg-white p-1"
        >
          {views.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              onClick={() => go(v.id)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 text-sm font-semibold transition-colors',
                view === v.id ? 'bg-fjord text-paper' : 'text-ink-soft hover:text-ink',
              )}
            >
              <v.icon className="size-4" aria-hidden />
              {v.label}
            </button>
          ))}
        </div>
        {days.length === 0 ? (
          <p className="text-sm text-ink-soft">
            Defina datas ou a quantidade de dias da viagem para distribuir as atividades.
          </p>
        ) : null}
        <Button
          variant="secondary"
          className="ml-auto"
          onClick={() => setPlanning(true)}
          disabled={days.length === 0 || list.length === 0}
        >
          <Sparkles aria-hidden />
          Montar roteiro
        </Button>
        <Button
          onClick={() => setDialog({ activity: null, day: view === 'dia' ? dayIndex : null })}
        >
          <Plus aria-hidden />
          Nova atividade
        </Button>
      </div>

      {activities.isPending || categories.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : view === 'lista' ? (
        <BoardView
          trip={trip}
          days={days}
          activities={list}
          categories={categories.data ?? []}
          actions={actions}
          onAdd={(day) => setDialog({ activity: null, day })}
          onWishlist={setWishlistDay}
          onOpenDay={(day) => go('dia', day)}
          legs={legs}
        />
      ) : view === 'dia' ? (
        <DayView
          trip={trip}
          days={days}
          dayIndex={dayIndex}
          onDayChange={(day) => go('dia', day)}
          activities={list}
          categories={categories.data ?? []}
          actions={actions}
          onAdd={(day) => setDialog({ activity: null, day })}
          onWishlist={setWishlistDay}
        />
      ) : (
        <CalendarView days={days} activities={list} onOpenDay={(day) => go('dia', day)} />
      )}

      <ActivityDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        trip={trip}
        days={days}
        categories={categories.data ?? []}
        activity={dialog?.activity ?? null}
        defaultDay={dialog?.day ?? null}
      />
      <PlanDialog
        open={planning}
        onOpenChange={setPlanning}
        trip={trip}
        days={days}
        activities={list}
        categories={categories.data ?? []}
      />
      <WishlistPicker
        open={wishlistDay !== undefined}
        onOpenChange={(o) => !o && setWishlistDay(undefined)}
        trip={trip}
        day={wishlistDay ?? null}
        categories={categories.data ?? []}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Excluir esta atividade?"
        description={
          removing ? `"${removing.name}" sai do roteiro. O lugar salvo continua na wishlist.` : ''
        }
        confirmLabel="Excluir atividade"
        loading={m.remove.isPending}
        onConfirm={() =>
          removing &&
          m.remove.mutate(removing.id, {
            onSuccess: () => {
              toast.success('Atividade excluída.');
              setRemoving(null);
            },
          })
        }
      />
    </div>
  );
}
