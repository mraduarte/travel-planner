import type { TripSummary } from '@travel/contracts';
import { Link } from 'react-router';
import { formatDateRange, formatMoney, plural } from '@/lib/format';
import { TripCover } from './trip-cover';
import { TripStatusBadge } from './trip-status';

export function TripCard({ trip }: { trip: TripSummary }) {
  const dates = formatDateRange(trip.startDate, trip.endDate);
  const budget = formatMoney(trip.budgetAmount, trip.currency);
  const facts = [
    trip.days ? plural(trip.days, 'dia', 'dias') : null,
    trip.cityCount ? plural(trip.cityCount, 'cidade', 'cidades') : null,
    trip.placeCount ? plural(trip.placeCount, 'lugar salvo', 'lugares salvos') : null,
  ].filter(Boolean);

  return (
    <Link
      to={`/viagens/${trip.id}`}
      className="group flex flex-col overflow-hidden rounded-[var(--radius-panel)] border border-contour bg-white transition-shadow hover:shadow-[0_16px_40px_-24px_rgba(15,36,38,0.45)] focus-visible:outline-offset-4"
    >
      <div className="relative aspect-[2/1] overflow-hidden">
        <TripCover
          seed={trip.id}
          imageUrl={trip.coverImageUrl}
          className="transition-transform duration-500 group-hover:scale-[1.02]"
        />
        <div className="absolute left-3 top-3">
          <TripStatusBadge status={trip.status} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[19px] font-semibold leading-snug">{trip.name}</h3>
          {trip.countries.length > 0 ? (
            <span
              className="shrink-0 text-lg leading-none"
              title={trip.countries.map((c) => c.name).join(', ')}
            >
              {trip.countries
                .slice(0, 4)
                .map((c) => c.flag)
                .join(' ')}
              {trip.countries.length > 4 ? (
                <span className="ml-1 text-xs text-ink-soft">+{trip.countries.length - 4}</span>
              ) : null}
            </span>
          ) : null}
        </div>
        <p className="text-sm text-ink-soft">
          {trip.countries.length > 0
            ? trip.countries.map((c) => c.name).join(', ')
            : 'Destinos ainda não definidos'}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-[13px] text-ink-soft">
          <span className="font-medium text-ink">{dates ?? 'Sem datas'}</span>
          {facts.map((fact) => (
            <span key={fact}>{fact}</span>
          ))}
          {budget ? <span>Orçamento {budget}</span> : null}
        </div>
      </div>
    </Link>
  );
}
