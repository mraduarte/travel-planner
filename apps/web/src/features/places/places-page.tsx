import type { Place } from '@travel/contracts';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { QueryError } from '@/components/ui/query-error';
import { Skeleton } from '@/components/ui/skeleton';
import { useTripContext } from '@/features/trips/trip-layout';
import { cn } from '@/lib/cn';
import { useCategories } from './api';
import { ExplorePlaces } from './explore-places';
import { PlaceDialog } from './place-dialog';
import { SavedPlaces } from './saved-places';

export function PlacesPage() {
  const { trip } = useTripContext();
  const [params, setParams] = useSearchParams();
  const view = params.get('ver') === 'explorar' ? 'explore' : 'saved';
  const categories = useCategories();
  const cities = trip.destinations.flatMap((c) => c.cities);
  const [dialog, setDialog] = useState<{ open: boolean; place: Place | null }>({
    open: false,
    place: null,
  });

  const setView = (next: 'saved' | 'explore') =>
    setParams(next === 'explore' ? { ver: 'explorar' } : {}, { replace: true });

  return (
    <div>
      <div
        className="inline-flex rounded-[var(--radius-control)] bg-paper-deep p-1"
        role="tablist"
        aria-label="Lugares"
      >
        {(
          [
            ['saved', `Wishlist (${trip.placeCount})`],
            ['explore', 'Explorar'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            onClick={() => setView(key)}
            className={cn(
              'rounded-md px-4 py-1.5 text-sm font-semibold transition-colors',
              view === key ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {categories.isPending ? (
          <Skeleton className="h-40" />
        ) : categories.isError ? (
          <QueryError error={categories.error} onRetry={() => categories.refetch()} />
        ) : view === 'saved' ? (
          <SavedPlaces
            tripId={trip.id}
            categories={categories.data}
            cities={cities}
            onEdit={(place) => setDialog({ open: true, place })}
            onAdd={() => setDialog({ open: true, place: null })}
            onExplore={() => setView('explore')}
          />
        ) : (
          <ExplorePlaces tripId={trip.id} cities={cities} categories={categories.data} />
        )}
      </div>

      {categories.data ? (
        <PlaceDialog
          open={dialog.open}
          onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
          tripId={trip.id}
          place={dialog.place}
          categories={categories.data}
          cities={cities}
          defaultCurrency={trip.destinations[0]?.currencies[0] ?? trip.currency}
        />
      ) : null}
    </div>
  );
}
