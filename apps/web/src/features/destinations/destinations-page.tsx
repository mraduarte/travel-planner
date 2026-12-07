import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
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
import type { TripCity, TripCountry } from '@travel/contracts';
import { Globe2, GripVertical, MapPin, Pencil, Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { useDestinationMutations } from '@/features/trips/api/hooks';
import { useTripContext } from '@/features/trips/trip-layout';
import { cn } from '@/lib/cn';
import { formatDateRange, plural } from '@/lib/format';
import { CitySearch } from './city-search';
import { CountryPicker } from './country-picker';
import { CityDialog, CountryDialog } from './edit-dialogs';

function SortableItem({
  id,
  children,
  label,
}: {
  id: string;
  label: string;
  children: (handle: ReactNode) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  const handle = (
    <button
      type="button"
      className="grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-md text-ink-soft hover:bg-paper-deep active:cursor-grabbing"
      aria-label={`Mover ${label}`}
      {...attributes}
      {...listeners}
    >
      <GripVertical className="size-4" aria-hidden />
    </button>
  );
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && 'relative z-10 opacity-90 shadow-lg')}
    >
      {children(handle)}
    </div>
  );
}

function useDndSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}

export function DestinationsPage() {
  const { trip } = useTripContext();
  const m = useDestinationMutations(trip.id);
  const sensors = useDndSensors();
  const [editingCountry, setEditingCountry] = useState<TripCountry | null>(null);
  const [editingCity, setEditingCity] = useState<TripCity | null>(null);
  const [removing, setRemoving] = useState<{
    kind: 'country' | 'city';
    id: string;
    name: string;
  } | null>(null);

  const onCountriesDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = trip.destinations.map((c) => c.id);
    m.reorderCountries.mutate(
      arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))),
    );
  };

  const onCitiesDragEnd =
    (country: TripCountry) =>
    ({ active, over }: DragEndEvent) => {
      if (!over || active.id === over.id) return;
      const ids = country.cities.map((c) => c.id);
      m.reorderCities.mutate({
        countryId: country.id,
        ids: arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))),
      });
    };

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-soft">Arraste para mudar a ordem. Datas e noites são opcionais.</p>
        <CountryPicker
          exclude={trip.destinations.map((c) => c.countryCode)}
          disabled={m.addCountry.isPending}
          onPick={(countryCode) =>
            m.addCountry.mutate(
              { countryCode },
              { onSuccess: (country) => toast.success(`${country.name} adicionado.`) },
            )
          }
        />
      </div>

      {trip.destinations.length === 0 ? (
        <div className="mt-6">
          <EmptyState icon={Globe2} title="Comece pelo país">
            Adicione os países da viagem. Depois, inclua as cidades de cada um.
          </EmptyState>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onCountriesDragEnd}
        >
          <SortableContext
            items={trip.destinations.map((c) => c.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="mt-6 space-y-4">
              {trip.destinations.map((country) => (
                <SortableItem key={country.id} id={country.id} label={country.name}>
                  {(handle) => (
                    <section className="rounded-[var(--radius-panel)] border border-contour bg-white">
                      <header className="flex items-center gap-2 border-b border-contour px-3 py-3 sm:px-4">
                        {handle}
                        <span className="text-2xl leading-none">{country.flag}</span>
                        <div className="min-w-0 flex-1">
                          <h2 className="truncate text-lg font-semibold">{country.name}</h2>
                          <p className="truncate text-[13px] text-ink-soft">
                            {[
                              formatDateRange(country.arrivalDate, country.departureDate),
                              country.plannedDays
                                ? plural(country.plannedDays, 'dia', 'dias')
                                : null,
                              country.currencies.join(', '),
                            ]
                              .filter(Boolean)
                              .join(', ')}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar ${country.name}`}
                          onClick={() => setEditingCountry(country)}
                        >
                          <Pencil aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remover ${country.name}`}
                          onClick={() =>
                            setRemoving({ kind: 'country', id: country.id, name: country.name })
                          }
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </header>

                      <div className="space-y-1 p-2 sm:p-3">
                        <DndContext
                          sensors={sensors}
                          collisionDetection={closestCenter}
                          onDragEnd={onCitiesDragEnd(country)}
                        >
                          <SortableContext
                            items={country.cities.map((c) => c.id)}
                            strategy={verticalListSortingStrategy}
                          >
                            {country.cities.map((city) => (
                              <SortableItem key={city.id} id={city.id} label={city.name}>
                                {(cityHandle) => (
                                  <div className="flex items-center gap-2 rounded-[var(--radius-control)] bg-white px-1 py-1.5 hover:bg-paper">
                                    {cityHandle}
                                    <MapPin
                                      className={cn(
                                        'size-4 shrink-0',
                                        city.lat !== null ? 'text-fjord' : 'text-contour',
                                      )}
                                      aria-hidden
                                    />
                                    <button
                                      type="button"
                                      className="min-w-0 flex-1 text-left"
                                      onClick={() => setEditingCity(city)}
                                    >
                                      <span className="block truncate font-medium">
                                        {city.name}
                                      </span>
                                      <span className="block truncate text-[13px] text-ink-soft">
                                        {[
                                          formatDateRange(city.arrivalDate, city.departureDate),
                                          city.nights !== null
                                            ? plural(city.nights, 'noite', 'noites')
                                            : 'Noites a definir',
                                          city.lat === null ? 'sem localização no mapa' : null,
                                        ]
                                          .filter(Boolean)
                                          .join(', ')}
                                      </span>
                                    </button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      aria-label={`Remover ${city.name}`}
                                      onClick={() =>
                                        setRemoving({ kind: 'city', id: city.id, name: city.name })
                                      }
                                    >
                                      <Trash2 aria-hidden />
                                    </Button>
                                  </div>
                                )}
                              </SortableItem>
                            ))}
                          </SortableContext>
                        </DndContext>
                        <div className="px-1 pt-1">
                          <CitySearch
                            countryCode={country.countryCode}
                            busy={
                              m.addCity.isPending && m.addCity.variables?.countryId === country.id
                            }
                            onPick={(city) => m.addCity.mutate({ countryId: country.id, ...city })}
                          />
                        </div>
                      </div>
                    </section>
                  )}
                </SortableItem>
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <CountryDialog
        country={editingCountry}
        onClose={() => setEditingCountry(null)}
        onSave={async (values) => {
          await m.updateCountry.mutateAsync({ id: editingCountry!.id, ...values });
          toast.success('País atualizado.');
        }}
      />
      <CityDialog
        city={editingCity}
        countries={trip.destinations}
        onClose={() => setEditingCity(null)}
        onSave={async ({ countryId, ...values }) => {
          const city = editingCity!;
          await m.updateCity.mutateAsync({ id: city.id, ...values });
          if (countryId !== city.tripCountryId) {
            const target = trip.destinations.find((c) => c.id === countryId)!;
            await m.reorderCities.mutateAsync({
              countryId,
              ids: [...target.cities.map((c) => c.id), city.id],
            });
          }
          toast.success('Cidade atualizada.');
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remover ${removing?.name}?`}
        description={
          removing?.kind === 'country'
            ? 'As cidades deste país também saem da viagem. Lugares salvos continuam, sem cidade vinculada.'
            : 'Lugares salvos nesta cidade continuam na viagem, sem cidade vinculada.'
        }
        confirmLabel="Remover"
        loading={m.removeCountry.isPending || m.removeCity.isPending}
        onConfirm={() => {
          if (!removing) return;
          const mutation = removing.kind === 'country' ? m.removeCountry : m.removeCity;
          mutation.mutate(removing.id, { onSuccess: () => setRemoving(null) });
        }}
      />
    </div>
  );
}
