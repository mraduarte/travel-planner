import {
  defaultPlaceCategories,
  type PlaceCategory,
  type PlaceSearchResult,
  type TripCity,
} from '@travel/contracts';
import { Check, Compass, MapPinned, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { QueryError } from '@/components/ui/query-error';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiRequestError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDistance, formatRelative } from '@/lib/format';
import { useDebounced } from '@/lib/use-debounced';
import { useNearbySearch, usePlaceMutations, usePlaces } from './api';
import { CategoryIcon } from './category-icon';

const searchable = defaultPlaceCategories.filter(
  (c) => c.slug !== 'free-tour' && c.slug !== 'other',
);

interface ExplorePlacesProps {
  tripId: string;
  cities: TripCity[];
  categories: PlaceCategory[];
}

export function ExplorePlaces({ tripId, cities, categories }: ExplorePlacesProps) {
  const located = cities.filter((c) => c.lat !== null && c.lng !== null);
  const [cityId, setCityId] = useState(located[0]?.id ?? '');
  const [category, setCategory] = useState<string>('attraction');
  const [text, setText] = useState('');
  const [radius, setRadius] = useState(2000);
  const q = useDebounced(text.trim(), 500);
  const city = located.find((c) => c.id === cityId);
  const search = useNearbySearch({
    lat: city?.lat,
    lng: city?.lng,
    category: q ? undefined : category,
    q: q || undefined,
    radius,
  });
  const saved = usePlaces(tripId, { sort: 'recent' });
  const m = usePlaceMutations(tripId);
  const savedRefs = new Set((saved.data ?? []).map((p) => p.providerRef).filter(Boolean));
  const categoryBySlug = new Map(categories.filter((c) => c.slug).map((c) => [c.slug!, c]));

  if (located.length === 0) {
    return (
      <EmptyState
        icon={MapPinned}
        title="Nenhuma cidade com localização"
        action={
          <Button asChild>
            <Link to="../destinos">Ir para destinos</Link>
          </Button>
        }
      >
        Para explorar lugares por perto, adicione uma cidade escolhendo um resultado da busca, que
        já vem com a localização no mapa.
      </EmptyState>
    );
  }

  const save = async (result: PlaceSearchResult) => {
    const target = categoryBySlug.get(result.categorySlug) ?? categoryBySlug.get('other');
    if (!target) return;
    try {
      await m.create.mutateAsync({
        name: result.name,
        categoryId: target.id,
        cityId: city?.id ?? null,
        address: result.address,
        lat: result.lat,
        lng: result.lng,
        providerRef: result.providerRef,
        website: result.website ?? '',
        openingHours: result.openingHours,
      });
      toast.success(`${result.name} salvo na wishlist.`);
    } catch (error) {
      toast.error(error instanceof ApiRequestError ? error.message : 'Não foi possível salvar.');
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <Select
          className="h-10"
          aria-label="Cidade"
          value={cityId}
          onChange={(e) => setCityId(e.target.value)}
        >
          {located.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <div className="relative min-w-52 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
            aria-hidden
          />
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Buscar por nome, ex.: Coliseu"
            className="h-10 pl-9"
            aria-label="Buscar lugar pelo nome"
          />
        </div>
        <Select
          className="h-10"
          aria-label="Distância"
          value={radius}
          onChange={(e) => setRadius(Number(e.target.value))}
        >
          <option value={1000}>Até 1 km</option>
          <option value={2000}>Até 2 km</option>
          <option value={5000}>Até 5 km</option>
          <option value={10000}>Até 10 km</option>
        </Select>
      </div>

      <div
        className={cn('mt-3 flex flex-wrap gap-2', q && 'opacity-50')}
        role="group"
        aria-label="Categoria"
      >
        {searchable.map((c) => (
          <button
            key={c.slug}
            type="button"
            onClick={() => {
              setCategory(c.slug);
              setText('');
            }}
            aria-pressed={!q && category === c.slug}
            className={cn(
              'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
              !q && category === c.slug
                ? 'border-fjord bg-fjord text-paper'
                : 'border-contour bg-white text-ink hover:bg-paper-deep',
            )}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {search.isPending ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : search.isError ? (
          <QueryError error={search.error} onRetry={() => search.refetch()} />
        ) : search.data.results.length === 0 ? (
          <EmptyState icon={Compass} title="Nada encontrado por aqui">
            Aumente a distância, troque a categoria ou busque pelo nome. Se o lugar não está no
            OpenStreetMap, adicione manualmente.
          </EmptyState>
        ) : (
          <>
            <ul
              className={cn(
                'divide-y divide-contour overflow-hidden rounded-[var(--radius-panel)] border border-contour bg-white',
                search.isFetching && 'opacity-70',
              )}
            >
              {search.data.results.map((result) => {
                const cat = categoryBySlug.get(result.categorySlug);
                const isSaved = savedRefs.has(result.providerRef);
                return (
                  <li
                    key={result.providerRef}
                    className="flex items-center gap-3 px-3 py-3 sm:px-4"
                  >
                    <CategoryIcon icon={cat?.icon ?? 'map-pin'} color={cat?.color ?? '#5B6B6C'} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{result.name}</p>
                      <p className="truncate text-[13px] text-ink-soft">
                        {[
                          cat?.name,
                          formatDistance(result.distanceMeters),
                          result.address,
                          result.openingHours ? `Horário: ${result.openingHours}` : null,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    </div>
                    {isSaved ? (
                      <span className="inline-flex items-center gap-1 text-sm font-medium text-fjord-600">
                        <Check className="size-4" aria-hidden />
                        Salvo
                      </span>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={
                          m.create.isPending &&
                          m.create.variables?.providerRef === result.providerRef
                        }
                        onClick={() => save(result)}
                      >
                        <Plus aria-hidden />
                        Salvar
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-ink-soft">
              Dados © colaboradores do OpenStreetMap, consultados{' '}
              {formatRelative(search.data.meta.fetchedAt)}.
              {search.data.meta.stale
                ? ' A busca está indisponível agora; estes são os últimos resultados salvos.'
                : ''}{' '}
              Avaliações e preços não vêm da busca: preencha ao salvar, se quiser.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
