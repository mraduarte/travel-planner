import { Plus } from 'lucide-react';
import { useState } from 'react';
import { RouteMap } from '@/components/brand/route-map';
import { Button } from '@/components/ui/button';
import { QueryError } from '@/components/ui/query-error';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { useTrips } from './api/hooks';
import { TripCard } from './components/trip-card';
import { TripFormDialog } from './components/trip-form-dialog';

export function TripsPage() {
  const { state } = useAuth();
  const firstName = state.status === 'authenticated' ? state.user.name.split(' ')[0] : '';
  const trips = useTrips();
  const [creating, setCreating] = useState(false);
  const hasTrips = (trips.data?.length ?? 0) > 0;

  return (
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-ink-soft">Olá, {firstName}</p>
          <h1 className="mt-1 text-[34px] font-semibold leading-tight">Suas viagens</h1>
        </div>
        {hasTrips ? (
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            Nova viagem
          </Button>
        ) : null}
      </header>

      <div className="mt-8">
        {trips.isPending ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-72 rounded-[var(--radius-panel)]" />
            ))}
          </div>
        ) : trips.isError ? (
          <QueryError error={trips.error} onRetry={() => trips.refetch()} />
        ) : hasTrips ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {trips.data.map((trip) => (
              <TripCard key={trip.id} trip={trip} />
            ))}
          </div>
        ) : (
          <section
            aria-labelledby="empty-title"
            className="grid items-center gap-8 overflow-hidden rounded-[var(--radius-panel)] bg-paper-deep px-6 py-10 sm:px-10 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]"
          >
            <div className="max-w-md">
              <h2 id="empty-title" className="text-[26px] font-semibold leading-tight">
                Nenhuma viagem por aqui ainda
              </h2>
              <p className="mt-3 leading-relaxed text-ink-soft">
                Comece só com um nome. Datas, cidades e orçamento podem entrar depois, conforme você
                decide.
              </p>
              <Button size="lg" className="mt-6" onClick={() => setCreating(true)}>
                <Plus aria-hidden />
                Criar viagem
              </Button>
            </div>
            <RouteMap tone="light" className="mx-auto max-w-[240px] md:max-w-sm" />
          </section>
        )}
      </div>

      <TripFormDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
