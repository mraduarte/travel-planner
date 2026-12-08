import {
  type Activity,
  type ItineraryDay,
  type PlaceCategory,
  type PlanOptions,
  defaultPlanOptions,
  planItinerary,
  type TripDetail,
} from '@travel/contracts';
import { AlertTriangle, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { toastError } from '@/lib/toast-error';
import { useActivityMutations } from './api';
import { cityNames, dayLabel } from './days';

const MEAL_SLUGS = new Set(['restaurant', 'cafe', 'bar']);

/** Monta o roteiro automaticamente e mostra a prévia antes de aplicar. */
export function PlanDialog({
  open,
  onOpenChange,
  trip,
  days,
  activities,
  categories,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: TripDetail;
  days: ItineraryDay[];
  activities: Activity[];
  categories: PlaceCategory[];
}) {
  const m = useActivityMutations(trip.id);
  const [options, setOptions] = useState<PlanOptions>(defaultPlanOptions);
  const set = <K extends keyof PlanOptions>(key: K, value: PlanOptions[K]) =>
    setOptions((o) => ({ ...o, [key]: value }));
  const byId = useMemo(() => new Map(activities.map((a) => [a.id, a])), [activities]);
  const mealCategory = useMemo(
    () => new Set(categories.filter((c) => c.slug && MEAL_SLUGS.has(c.slug)).map((c) => c.id)),
    [categories],
  );
  const validTimes =
    /^\d{2}:\d{2}$/.test(options.dayStart) &&
    /^\d{2}:\d{2}$/.test(options.dayEnd) &&
    options.dayStart < options.dayEnd;

  const plan = useMemo(() => {
    if (!open || !validTimes) return null;
    return planItinerary(
      {
        days,
        cities: trip.destinations
          .flatMap((c) => c.cities)
          .map((c) => ({ id: c.id, name: c.name, lat: c.lat, lng: c.lng })),
        activities: activities.map((a) => ({
          ...a,
          meal: a.categoryId !== null && mealCategory.has(a.categoryId),
        })),
      },
      options,
    );
  }, [open, validTimes, days, trip, activities, mealCategory, options]);

  const changed = new Map((plan?.assignments ?? []).filter((a) => a.changed).map((a) => [a.id, a]));
  const touchedDays = (plan?.days ?? []).filter((d) => d.activityIds.some((id) => changed.has(id)));

  const apply = () => {
    if (!plan) return;
    m.applyPlan.mutate(
      {
        days: touchedDays.map((d) => ({ dayIndex: d.dayIndex, ids: d.activityIds })),
        times: (options.suggestTimes ? [...changed.values()] : []).map((a) => ({
          id: a.id,
          startTime: a.startTime ?? '',
          endTime: a.endTime ?? '',
        })),
      },
      {
        onSuccess: () => {
          toast.success(
            `Roteiro montado: ${changed.size} ${changed.size === 1 ? 'atividade organizada' : 'atividades organizadas'}.`,
          );
          onOpenChange(false);
        },
        onError: (e) => toastError(e),
      },
    );
  };

  const timeOf = (id: string) => {
    const a = changed.get(id);
    const current = byId.get(id);
    const start = a?.startTime ?? current?.startTime;
    const end = a?.endTime ?? current?.endTime;
    return start ? (end ? `${start}–${end}` : start) : 'Sem horário';
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title="Montar roteiro"
      description="Distribuo as atividades pelos dias da cidade certa, junto as que ficam perto e coloco na ordem do caminho mais curto. Nada muda até você aplicar."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={apply}
            loading={m.applyPlan.isPending}
            disabled={!plan || changed.size === 0}
          >
            <Sparkles aria-hidden />
            {changed.size > 0
              ? `Aplicar em ${changed.size} ${changed.size === 1 ? 'atividade' : 'atividades'}`
              : 'Nada para mudar'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-1.5 text-sm font-medium">O que organizar</legend>
          {(
            [
              ['UNSCHEDULED', 'Só as sem dia', 'O que já está nos dias fica como está.'],
              ['ALL', 'Reorganizar tudo', 'Mantém só o que está reservado, pago ou visitado.'],
            ] as const
          ).map(([value, label, hint]) => (
            <label
              key={value}
              className={cn(
                'flex cursor-pointer gap-2.5 rounded-[var(--radius-control)] border p-3',
                options.mode === value ? 'border-fjord bg-fjord-100/50' : 'border-contour bg-white',
              )}
            >
              <input
                type="radio"
                name="plan-mode"
                className="mt-1 size-4 accent-fjord"
                checked={options.mode === value}
                onChange={() => set('mode', value)}
              />
              <span>
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-[13px] text-ink-soft">{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:items-end">
          <Field label="Começar às">
            <Input
              type="time"
              value={options.dayStart}
              onChange={(e) => set('dayStart', e.target.value)}
            />
          </Field>
          <Field label="Terminar às">
            <Input
              type="time"
              value={options.dayEnd}
              onChange={(e) => set('dayEnd', e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 pb-3 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-fjord"
              checked={options.suggestTimes}
              onChange={(e) => set('suggestTimes', e.target.checked)}
            />
            Sugerir horários
          </label>
          <label className="flex items-center gap-2 pb-3 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-fjord"
              checked={options.lunch}
              onChange={(e) => set('lunch', e.target.checked)}
            />
            Pausa para almoço
          </label>
        </div>

        {!validTimes ? (
          <p className="text-sm text-danger">O horário de término precisa ser depois do início.</p>
        ) : plan && changed.size === 0 && plan.unplaced.length === 0 ? (
          <p className="rounded-[var(--radius-control)] border border-dashed border-contour p-4 text-center text-sm text-ink-soft">
            {options.mode === 'UNSCHEDULED'
              ? 'Não há atividades sem dia para encaixar. Escolha "Reorganizar tudo" para rearrumar os dias.'
              : 'O roteiro já está organizado assim.'}
          </p>
        ) : plan ? (
          <div
            className="max-h-[42vh] space-y-3 overflow-y-auto pr-1"
            aria-label="Prévia do roteiro"
          >
            {plan.unplaced.length > 0 || plan.notes.length > 0 ? (
              <ul className="space-y-1 rounded-[var(--radius-control)] bg-trail/15 px-3 py-2 text-[13px] text-trail-700">
                {plan.unplaced.map((u) => (
                  <li key={u.id} className="flex gap-1.5">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    {`"${u.name}" ficou sem dia. ${u.reason}`}
                  </li>
                ))}
                {plan.notes.map((n) => (
                  <li key={n} className="flex gap-1.5">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    {n}
                  </li>
                ))}
              </ul>
            ) : null}
            {touchedDays.map((d) => {
              const day = days[d.dayIndex]!;
              return (
                <section
                  key={d.dayIndex}
                  className="rounded-[var(--radius-control)] border border-contour bg-white"
                >
                  <h3 className="border-b border-contour px-3 py-2 text-sm font-semibold">
                    {dayLabel(day)}
                    {day.cityIds.length > 0 ? (
                      <span className="ml-2 font-normal text-ink-soft">
                        {cityNames(trip, day.cityIds)}
                      </span>
                    ) : null}
                  </h3>
                  <ol className="divide-y divide-contour text-sm">
                    {d.activityIds.map((id) => {
                      const isNew = changed.has(id);
                      return (
                        <li
                          key={id}
                          className={cn(
                            'flex items-center gap-3 px-3 py-1.5',
                            !isNew && 'text-ink-soft',
                          )}
                        >
                          <span className="w-[92px] shrink-0 tabular-nums">{timeOf(id)}</span>
                          <span className="min-w-0 flex-1 truncate">{byId.get(id)?.name}</span>
                          {isNew ? (
                            <Badge tone="fjord">
                              {byId.get(id)?.dayIndex === d.dayIndex
                                ? 'novo horário'
                                : 'entra aqui'}
                            </Badge>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                </section>
              );
            })}
          </div>
        ) : null}
        <p className="text-[12px] text-ink-soft">
          Usa a cidade de cada atividade (ou a mais próxima pela localização), a duração informada
          (90 min quando falta) e deslocamentos estimados. Restaurantes, cafés e bares vão para o
          almoço ou o jantar.
        </p>
      </div>
    </Dialog>
  );
}
