import { buildItineraryDays } from '@travel/contracts';
import { List, Map as MapIcon, MapPinOff } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { useActivities } from '@/features/itinerary/api';
import { dayLabel } from '@/features/itinerary/days';
import { useCategories, usePlaces } from '@/features/places/api';
import { CategoryIcon } from '@/features/places/category-icon';
import { useTripContext } from '@/features/trips/trip-layout';
import { cn } from '@/lib/cn';
import { type MapLine, type MapPoint, TripMap } from './trip-map';

const FJORD = '#123b3a';
const TRAIL = '#f2b33d';

const layers = [
  { id: 'cities', label: 'Cidades' },
  { id: 'places', label: 'Lugares salvos' },
  { id: 'activities', label: 'Atividades' },
] as const;
type Layer = (typeof layers)[number]['id'];

export function MapPage() {
  const { trip } = useTripContext();
  const activities = useActivities(trip.id).data ?? [];
  const places = usePlaces(trip.id, { sort: 'name' }).data ?? [];
  const categories = useCategories().data ?? [];
  const [visible, setVisible] = useState<Record<Layer, boolean>>({
    cities: true,
    places: true,
    activities: true,
  });
  const [day, setDay] = useState<string>('all');
  const [categoryId, setCategoryId] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'map' | 'list'>('map');

  const days = useMemo(() => buildItineraryDays(trip, activities), [trip, activities]);
  const byCategory = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const cities = trip.destinations.flatMap((c) => c.cities);

  const { points, lines } = useMemo(() => {
    const points: MapPoint[] = [];
    const lines: MapLine[] = [];
    const located = cities.filter((c) => c.lat !== null && c.lng !== null);
    if (visible.cities) {
      located.forEach((c, i) =>
        points.push({
          id: `city:${c.id}`,
          kind: 'city',
          lat: c.lat!,
          lng: c.lng!,
          title: c.name,
          color: FJORD,
          label: String(i + 1),
          subtitle: c.nights !== null ? `${c.nights} noites` : undefined,
        }),
      );
      lines.push({
        id: 'cities',
        coordinates: located.map((c) => [c.lng!, c.lat!]),
        color: TRAIL,
        dashed: true,
      });
    }
    if (visible.places) {
      for (const p of places) {
        if (p.lat === null || p.lng === null) continue;
        if (categoryId && p.categoryId !== categoryId) continue;
        const category = byCategory.get(p.categoryId);
        points.push({
          id: `place:${p.id}`,
          kind: 'place',
          lat: p.lat,
          lng: p.lng,
          title: p.name,
          subtitle: [
            category?.name,
            p.scheduledDays.length
              ? `no roteiro: dia ${p.scheduledDays.map((d) => d + 1).join(', ')}`
              : 'só na wishlist',
          ]
            .filter(Boolean)
            .join(', '),
          color: category?.color ?? FJORD,
        });
      }
    }
    if (visible.activities) {
      const shown = activities.filter(
        (a) =>
          a.lat !== null &&
          a.lng !== null &&
          a.dayIndex !== null &&
          a.status !== 'CANCELLED' &&
          (day === 'all' || a.dayIndex === Number(day)) &&
          (!categoryId || a.categoryId === categoryId),
      );
      const byDay = new Map<number, typeof shown>();
      for (const a of shown) byDay.set(a.dayIndex!, [...(byDay.get(a.dayIndex!) ?? []), a]);
      for (const [dayIndex, list] of byDay) {
        list.forEach((a, i) =>
          points.push({
            id: `activity:${a.id}`,
            kind: 'activity',
            lat: a.lat!,
            lng: a.lng!,
            title: a.name,
            subtitle: [days[dayIndex] ? dayLabel(days[dayIndex]) : null, a.startTime]
              .filter(Boolean)
              .join(', '),
            color: TRAIL,
            label: String(i + 1),
          }),
        );
        lines.push({
          id: `day-${dayIndex}`,
          coordinates: list.map((a) => [a.lng!, a.lat!]),
          color: FJORD,
        });
      }
    }
    return { points, lines };
  }, [cities, places, activities, visible, day, categoryId, byCategory, days]);

  const onSelect = useCallback((id: string) => setSelected(id), []);
  const hasAnyLocation = cities.some((c) => c.lat !== null) || places.some((p) => p.lat !== null);

  if (!hasAnyLocation) {
    return (
      <EmptyState
        icon={MapPinOff}
        title="Nada para mostrar no mapa ainda"
        action={
          <Button asChild>
            <Link to="../destinos">Adicionar cidades</Link>
          </Button>
        }
      >
        Cidades escolhidas pela busca e lugares salvos com localização aparecem aqui.
      </EmptyState>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <fieldset className="flex flex-wrap gap-3">
          <legend className="sr-only">Camadas do mapa</legend>
          {layers.map((l) => (
            <label key={l.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-fjord"
                checked={visible[l.id]}
                onChange={(e) => setVisible((v) => ({ ...v, [l.id]: e.target.checked }))}
              />
              {l.label}
            </label>
          ))}
        </fieldset>
        <div className="w-52">
          <Select
            aria-label="Filtrar atividades por dia"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          >
            <option value="all">Todos os dias</option>
            {days.map((d) => (
              <option key={d.index} value={d.index}>
                {dayLabel(d)}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-52">
          <Select
            aria-label="Filtrar por categoria"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">Todas as categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="ml-auto inline-flex rounded-[var(--radius-control)] border border-contour bg-white p-1 lg:hidden">
          {(['map', 'list'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={mobileView === v}
              onClick={() => setMobileView(v)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 text-sm font-semibold',
                mobileView === v ? 'bg-fjord text-paper' : 'text-ink-soft',
              )}
            >
              {v === 'map' ? (
                <MapIcon className="size-4" aria-hidden />
              ) : (
                <List className="size-4" aria-hidden />
              )}
              {v === 'map' ? 'Mapa' : 'Lista'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className={cn(mobileView === 'list' && 'hidden lg:block')}>
          <TripMap
            points={points}
            lines={lines}
            selectedId={selected}
            onSelect={onSelect}
            className="h-[62vh] min-h-[420px] overflow-hidden rounded-[var(--radius-panel)] border border-contour"
          />
          <p className="mt-2 text-[12px] text-ink-soft">
            Linha tracejada: ordem das cidades. Linha contínua: sequência das atividades de cada
            dia, em linha reta.
          </p>
        </div>
        <ul
          className={cn(
            'max-h-[62vh] divide-y divide-contour overflow-y-auto rounded-[var(--radius-panel)] border border-contour bg-white',
            mobileView === 'map' && 'hidden lg:block',
          )}
          aria-label="Itens no mapa"
        >
          {points.length === 0 ? (
            <li className="p-4 text-sm text-ink-soft">Nenhum item com esses filtros.</li>
          ) : null}
          {points.map((p) => {
            const place = p.kind === 'place' ? places.find((x) => `place:${x.id}` === p.id) : null;
            const category = place ? byCategory.get(place.categoryId) : null;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(p.id);
                    setMobileView('map');
                  }}
                  className={cn(
                    'flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-paper-deep/60',
                    selected === p.id && 'bg-fjord-100/60',
                  )}
                >
                  {category ? (
                    <CategoryIcon icon={category.icon} color={category.color} size="sm" />
                  ) : (
                    <span
                      className="grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-bold"
                      style={{
                        background: p.color,
                        color: p.kind === 'activity' ? '#0f2426' : '#f7f8f4',
                      }}
                      aria-hidden
                    >
                      {p.label}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{p.title}</span>
                    {p.subtitle ? (
                      <span className="block truncate text-[12px] text-ink-soft">{p.subtitle}</span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
