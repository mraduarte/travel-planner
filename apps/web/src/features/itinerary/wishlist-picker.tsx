import type { ItineraryDay, PlaceCategory, TripDetail } from '@travel/contracts';
import { Check, Heart, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryIcon } from '@/features/places/category-icon';
import { usePlaces } from '@/features/places/api';
import { useDebounced } from '@/lib/use-debounced';
import { toastError } from '@/lib/toast-error';
import { useActivityMutations } from './api';
import { dayLabel } from './days';

interface WishlistPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: TripDetail;
  day: ItineraryDay | null;
  categories: PlaceCategory[];
}

/** Traz lugares salvos para um dia. Os que já estão no roteiro aparecem marcados. */
export function WishlistPicker({ open, onOpenChange, trip, day, categories }: WishlistPickerProps) {
  const [q, setQ] = useState('');
  const query = useDebounced(q, 250);
  const [onlyPending, setOnlyPending] = useState(true);
  const places = usePlaces(trip.id, {
    q: query || undefined,
    sort: 'name',
    ...(onlyPending ? { scheduled: 'false' as const } : {}),
  });
  const m = useActivityMutations(trip.id);
  const [added, setAdded] = useState<string[]>([]);
  const byCategory = new Map(categories.map((c) => [c.id, c]));
  const dayCities = new Set(day?.cityIds ?? []);

  const sorted = [...(places.data ?? [])].sort(
    (a, b) => Number(dayCities.has(b.cityId ?? '')) - Number(dayCities.has(a.cityId ?? '')),
  );

  const add = (placeId: string, name: string) =>
    m.create.mutate(
      { placeId, dayIndex: day?.index ?? null },
      {
        onSuccess: () => {
          setAdded((list) => [...list, placeId]);
          toast.success(`${name} entrou no ${day ? dayLabel(day) : 'roteiro'}.`);
        },
        onError: (e) => toastError(e),
      },
    );

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setAdded([]);
        onOpenChange(o);
      }}
      size="lg"
      title={day ? `Adicionar ao ${dayLabel(day)}` : 'Adicionar da wishlist'}
      description="Lugares da cidade do dia aparecem primeiro."
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
            aria-hidden
          />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar nos lugares salvos"
            className="pl-9"
            aria-label="Buscar nos lugares salvos"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          <input
            type="checkbox"
            className="size-4 accent-fjord"
            checked={onlyPending}
            onChange={(e) => setOnlyPending(e.target.checked)}
          />
          Só os que ainda não estão no roteiro
        </label>
      </div>

      <div className="mt-4 max-h-[50vh] overflow-y-auto">
        {places.isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : sorted.length === 0 ? (
          <div className="rounded-[var(--radius-control)] border border-dashed border-contour p-6 text-center text-sm text-ink-soft">
            {query || onlyPending
              ? 'Nenhum lugar encontrado com esse filtro.'
              : 'Sua wishlist está vazia.'}{' '}
            <Link
              to="../lugares"
              className="font-semibold text-fjord underline-offset-2 hover:underline"
            >
              Explorar lugares
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-contour">
            {sorted.map((place) => {
              const category = byCategory.get(place.categoryId);
              const done = added.includes(place.id);
              return (
                <li key={place.id} className="flex items-center gap-3 py-2.5">
                  {category ? <CategoryIcon icon={category.icon} color={category.color} /> : null}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      {place.name}
                      {place.isFavorite ? (
                        <Heart className="size-3.5 fill-trail text-trail" aria-label="Favorito" />
                      ) : null}
                    </p>
                    <p className="truncate text-[13px] text-ink-soft">
                      {[
                        trip.destinations
                          .flatMap((c) => c.cities)
                          .find((c) => c.id === place.cityId)?.name,
                        place.scheduledDays.length > 0
                          ? `Já no roteiro: ${place.scheduledDays.map((d) => `dia ${d + 1}`).join(', ')}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join('. ')}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={done ? 'ghost' : 'secondary'}
                    disabled={done || m.create.isPending}
                    onClick={() => add(place.id, place.name)}
                  >
                    {done ? <Check aria-hidden /> : <Plus aria-hidden />}
                    {done ? 'Adicionado' : 'Adicionar'}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
