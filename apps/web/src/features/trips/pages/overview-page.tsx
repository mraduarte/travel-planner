import { buildItineraryDays, daysBetween, travelStyleLabels } from '@travel/contracts';
import { ArrowRight, Lightbulb, MapPinned, PiggyBank } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { formatMoney, plural } from '@/lib/format';
import { useBudget, useSavings } from '@/features/finance/api';
import { useActivities } from '@/features/itinerary/api';
import { useTransport } from '@/features/transport/api';
import { timeRange } from '@/features/itinerary/activity-card';
import { dayLabel } from '@/features/itinerary/days';
import { ActivityStatusBadge } from '@/features/itinerary/status';
import { useTripContext } from '../trip-layout';

export function OverviewPage() {
  const { trip } = useTripContext();
  const cities = trip.destinations.flatMap((c) => c.cities);
  const activities = useActivities(trip.id).data ?? [];
  const finance = useBudget(trip.id).data;
  const savings = useSavings(trip.id).data;
  const legs = useTransport(trip.id).data ?? [];
  const legsWithoutChoice = legs.filter((l) => !l.selectedOptionId).length;
  const orphanLegs = legs.filter((l) => l.orphaned === 'PAID').length;
  const days = buildItineraryDays(trip, activities);
  // Durante a viagem, começa por hoje; antes dela, pelo primeiro dia.
  const today = new Date().toISOString().slice(0, 10);
  const fromDay = trip.startDate ? Math.max(0, daysBetween(trip.startDate, today)) : 0;
  const upcoming = activities
    .filter(
      (a) =>
        a.dayIndex !== null &&
        a.dayIndex >= fromDay &&
        a.status !== 'CANCELLED' &&
        a.status !== 'VISITED',
    )
    .slice(0, 5);
  const toBook = activities.filter(
    (a) => a.requiresBooking && a.status !== 'BOOKED' && a.status !== 'CANCELLED',
  );
  const unscheduled = activities.filter((a) => a.dayIndex === null).length;
  const budget = formatMoney(trip.budgetAmount, trip.currency);
  const perPerson =
    trip.budgetAmount && trip.travelers > 1
      ? formatMoney(Number(trip.budgetAmount) / trip.travelers, trip.currency)
      : null;

  const suggestions = [
    trip.destinations.length === 0
      ? { text: 'Adicione o primeiro país da viagem.', to: 'destinos' }
      : null,
    trip.destinations.some((c) => c.cities.length === 0)
      ? { text: 'Há países sem cidades. Adicione onde vai ficar.', to: 'destinos' }
      : null,
    cities.some((c) => c.nights === null)
      ? {
          text: `${plural(cities.filter((c) => c.nights === null).length, 'cidade está', 'cidades estão')} sem noites definidas.`,
          to: 'destinos',
        }
      : null,
    !trip.budgetAmount
      ? { text: 'Defina um orçamento total para acompanhar os gastos depois.', to: null }
      : null,
    finance && trip.budgetAmount && finance.estimated > Number(trip.budgetAmount)
      ? { text: 'O estimado passou do orçamento. Veja onde ajustar.', to: 'orcamento' }
      : null,
    orphanLegs > 0
      ? {
          text: `${plural(orphanLegs, 'trecho reservado saiu', 'trechos reservados saíram')} da ordem das cidades.`,
          to: 'transportes',
        }
      : null,
    legsWithoutChoice > 0
      ? {
          text: `${plural(legsWithoutChoice, 'trecho está', 'trechos estão')} sem transporte escolhido.`,
          to: 'transportes',
        }
      : null,
    toBook.length > 0
      ? {
          text: `${plural(toBook.length, 'atividade precisa', 'atividades precisam')} de reserva.`,
          to: 'roteiro',
        }
      : null,
    unscheduled > 0
      ? {
          text: `${plural(unscheduled, 'atividade está', 'atividades estão')} sem dia definido.`,
          to: 'roteiro',
        }
      : null,
    trip.placeCount === 0 && cities.length > 0
      ? { text: 'Explore lugares perto das cidades e salve na wishlist.', to: 'lugares' }
      : null,
  ].filter((s): s is { text: string; to: string | null } => s !== null);

  const stats = [
    { label: 'Dias', value: trip.days ?? 'A definir' },
    { label: 'Países', value: trip.destinations.length },
    { label: 'Cidades', value: cities.length },
    { label: 'Lugares salvos', value: trip.placeCount },
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-8">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-contour bg-contour sm:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="bg-white px-4 py-4">
              <dt className="text-[13px] text-ink-soft">{stat.label}</dt>
              <dd className="mt-1 font-display text-[26px] font-semibold leading-none">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="route-title">
          <div className="flex items-center justify-between">
            <h2 id="route-title" className="text-xl font-semibold">
              Roteiro de destinos
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link to="destinos">
                Organizar
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
          {trip.destinations.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={MapPinned}
                title="Nenhum destino ainda"
                action={
                  <Button asChild>
                    <Link to="destinos">Adicionar destinos</Link>
                  </Button>
                }
              >
                Adicione países e cidades na ordem em que pretende visitar. Dá para reorganizar
                depois.
              </EmptyState>
            </div>
          ) : (
            <ol className="relative mt-4 space-y-5 border-l-2 border-dashed border-trail pl-6">
              {trip.destinations.map((country) => (
                <li key={country.id} className="relative">
                  <span
                    className="absolute -left-[33px] top-0.5 grid size-4 place-items-center rounded-full bg-trail ring-4 ring-paper"
                    aria-hidden
                  />
                  <p className="font-semibold">
                    <span className="mr-1.5">{country.flag}</span>
                    {country.name}
                  </p>
                  {country.cities.length > 0 ? (
                    <ul className="mt-1.5 flex flex-wrap gap-2">
                      {country.cities.map((city) => (
                        <li
                          key={city.id}
                          className="rounded-full bg-white px-3 py-1 text-sm ring-1 ring-contour"
                        >
                          {city.name}
                          <span className="ml-1.5 text-ink-soft">
                            {city.nights !== null
                              ? plural(city.nights, 'noite', 'noites')
                              : 'noites a definir'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-sm text-ink-soft">Nenhuma cidade ainda</p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-labelledby="upcoming-title">
          <div className="flex items-center justify-between">
            <h2 id="upcoming-title" className="text-xl font-semibold">
              Próximas atividades
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link to="roteiro">
                Ver roteiro
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
          {upcoming.length === 0 ? (
            <p className="mt-3 text-sm text-ink-soft">
              Nada agendado por enquanto.{' '}
              <Link
                to="roteiro"
                className="font-semibold text-fjord underline-offset-4 hover:underline"
              >
                Monte o dia a dia
              </Link>{' '}
              com os lugares da wishlist.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-contour rounded-[var(--radius-panel)] border border-contour bg-white">
              {upcoming.map((a) => {
                const day = days[a.dayIndex!];
                return (
                  <li key={a.id}>
                    <Link
                      to={`roteiro?ver=dia&dia=${a.dayIndex}`}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-paper-deep/60"
                    >
                      <span className="w-32 shrink-0 text-[13px] text-ink-soft">
                        {day ? dayLabel(day) : `Dia ${a.dayIndex! + 1}`}
                        {a.startTime ? (
                          <span className="block font-semibold tabular-nums text-fjord">
                            {timeRange(a)}
                          </span>
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">{a.name}</span>
                      <ActivityStatusBadge status={a.status} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {trip.description || trip.notes ? (
          <section className="space-y-3">
            {trip.description ? <p className="leading-relaxed">{trip.description}</p> : null}
            {trip.notes ? (
              <div className="rounded-[var(--radius-control)] bg-paper-deep p-4 text-sm leading-relaxed text-ink-soft">
                {trip.notes}
              </div>
            ) : null}
          </section>
        ) : null}
      </div>

      <aside className="space-y-6">
        <section className="rounded-[var(--radius-panel)] border border-contour bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Orçamento</h2>
            <Link
              to="orcamento"
              className="text-sm font-semibold text-fjord underline-offset-4 hover:underline"
            >
              Detalhes
            </Link>
          </div>
          <p className="mt-2 font-display text-[28px] font-semibold leading-none">
            {budget ?? 'Não definido'}
          </p>
          <p className="mt-2 text-sm text-ink-soft">
            {[
              plural(trip.travelers, 'viajante', 'viajantes'),
              perPerson ? `${perPerson} por pessoa` : null,
              trip.travelStyle ? travelStyleLabels[trip.travelStyle] : null,
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
          {finance ? (
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-contour pt-4 text-sm">
              <div>
                <dt className="text-[13px] text-ink-soft">Estimado</dt>
                <dd className="font-semibold tabular-nums">
                  {formatMoney(finance.estimated, trip.currency)}
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-ink-soft">Gasto</dt>
                <dd className="font-semibold tabular-nums">
                  {formatMoney(finance.spent, trip.currency)}
                </dd>
              </div>
            </dl>
          ) : null}
        </section>

        {savings ? (
          <Link
            to="cofrinho"
            className="block rounded-[var(--radius-panel)] bg-fjord p-5 text-paper hover:bg-fjord-600"
          >
            <p className="flex items-center gap-2 font-semibold">
              <PiggyBank className="size-5 text-trail" aria-hidden />
              Cofrinho
            </p>
            <p className="mt-2 font-display text-[26px] font-semibold leading-none">
              {formatMoney(savings.summary.saved, savings.goal.currency)}
            </p>
            <p className="mt-1 text-sm text-paper/80">
              {savings.summary.target !== null
                ? `de ${formatMoney(savings.summary.target, savings.goal.currency)}`
                : 'Defina uma meta'}
            </p>
            {savings.summary.progress !== null ? (
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-paper/15" aria-hidden>
                <div
                  className="h-full rounded-full bg-trail"
                  style={{ width: `${Math.round(savings.summary.progress * 100)}%` }}
                />
              </div>
            ) : null}
            {!savings.summary.updatedThisMonth ? (
              <p className="mt-3 text-[13px] text-paper/90">
                Atualize quanto você guardou este mês.
              </p>
            ) : null}
          </Link>
        ) : null}

        {suggestions.length > 0 ? (
          <section className="rounded-[var(--radius-panel)] bg-fjord-100/60 p-5">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Lightbulb className="size-5 text-fjord" aria-hidden />
              Próximos passos
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              {suggestions.map((s) => (
                <li key={s.text}>
                  {s.to ? (
                    <Link to={s.to} className="text-fjord underline-offset-4 hover:underline">
                      {s.text}
                    </Link>
                  ) : (
                    s.text
                  )}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </aside>
    </div>
  );
}
