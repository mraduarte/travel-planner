import type { ListPlacesQuery, Place, PlaceCategory, TripCity } from '@travel/contracts';
import {
  Bookmark,
  ExternalLink,
  ListPlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { QueryError } from '@/components/ui/query-error';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { formatDistance, formatMoney } from '@/lib/format';
import { useDebounced } from '@/lib/use-debounced';
import { useLists, usePlaceMutations, usePlaces } from './api';
import { CategoryIcon } from './category-icon';

interface SavedPlacesProps {
  tripId: string;
  categories: PlaceCategory[];
  cities: TripCity[];
  onEdit: (place: Place) => void;
  onAdd: () => void;
  onExplore: () => void;
}

export function SavedPlaces({
  tripId,
  categories,
  cities,
  onEdit,
  onAdd,
  onExplore,
}: SavedPlacesProps) {
  const [filters, setFilters] = useState<ListPlacesQuery>({ sort: 'recent' });
  const [text, setText] = useState('');
  const q = useDebounced(text.trim());
  const query = { ...filters, q: q || undefined };
  const places = usePlaces(tripId, query);
  const lists = useLists(tripId);
  const m = usePlaceMutations(tripId);
  const [removing, setRemoving] = useState<Place | null>(null);
  const [newList, setNewList] = useState<{ open: boolean; name: string; forPlace?: string }>({
    open: false,
    name: '',
  });

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const cityById = new Map(cities.map((c) => [c.id, c]));
  const setFilter = (patch: Partial<ListPlacesQuery>) => setFilters((f) => ({ ...f, ...patch }));
  const filtering = Boolean(
    q || filters.cityId || filters.categoryId || filters.favorite || filters.listId,
  );

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-52 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
            aria-hidden
          />
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Buscar nos salvos"
            className="h-10 pl-9"
            aria-label="Buscar nos lugares salvos"
          />
        </div>
        <Select
          className="h-10"
          aria-label="Filtrar por cidade"
          value={filters.cityId ?? ''}
          onChange={(e) => setFilter({ cityId: e.target.value || undefined })}
        >
          <option value="">Todas as cidades</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select
          className="h-10"
          aria-label="Filtrar por categoria"
          value={filters.categoryId ?? ''}
          onChange={(e) => setFilter({ categoryId: e.target.value || undefined })}
        >
          <option value="">Todas as categorias</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select
          className="h-10"
          aria-label="Filtrar por lista"
          value={filters.listId ?? ''}
          onChange={(e) => setFilter({ listId: e.target.value || undefined })}
        >
          <option value="">Todas as listas</option>
          {(lists.data ?? []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.name} ({l.placeCount})
            </option>
          ))}
        </Select>
        <Button
          variant={filters.favorite ? 'primary' : 'secondary'}
          className="h-10"
          aria-pressed={Boolean(filters.favorite)}
          onClick={() => setFilter({ favorite: filters.favorite ? undefined : 'true' })}
        >
          <Star aria-hidden className={filters.favorite ? 'fill-current' : undefined} />
          Favoritos
        </Button>
        <Select
          className="h-10"
          aria-label="Ordenar"
          value={filters.sort}
          onChange={(e) => setFilter({ sort: e.target.value as ListPlacesQuery['sort'] })}
        >
          <option value="recent">Mais recentes</option>
          <option value="name">Nome</option>
          <option value="rating">Avaliação</option>
          <option value="distance">Perto do centro</option>
        </Select>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="ghost" size="sm" onClick={() => setNewList({ open: true, name: '' })}>
          <ListPlus aria-hidden />
          Nova lista
        </Button>
        <Button variant="ghost" size="sm" onClick={onAdd}>
          <Plus aria-hidden />
          Adicionar manualmente
        </Button>
      </div>

      <div className="mt-4">
        {places.isPending ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : places.isError ? (
          <QueryError error={places.error} onRetry={() => places.refetch()} />
        ) : places.data.length === 0 ? (
          filtering ? (
            <EmptyState icon={Search} title="Nada com esses filtros">
              Tente limpar algum filtro ou buscar por outro nome.
            </EmptyState>
          ) : (
            <EmptyState
              icon={Bookmark}
              title="Sua wishlist está vazia"
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={onExplore}>Explorar lugares</Button>
                  <Button variant="secondary" onClick={onAdd}>
                    Adicionar manualmente
                  </Button>
                </div>
              }
            >
              Salve atrações, restaurantes e lojas que quer conhecer. Eles ficam aqui até você
              colocá-los num dia do roteiro.
            </EmptyState>
          )
        ) : (
          <ul
            className={cn(
              'divide-y divide-contour overflow-hidden rounded-[var(--radius-panel)] border border-contour bg-white',
              places.isFetching && 'opacity-70',
            )}
          >
            {places.data.map((place) => {
              const category = categoryById.get(place.categoryId);
              const city = place.cityId ? cityById.get(place.cityId) : undefined;
              const price = place.entryPrice
                ? formatMoney(place.entryPrice, place.entryCurrency ?? 'BRL')
                : null;
              const details = [
                category?.name,
                city?.name,
                formatDistance(place.distanceFromCityMeters)
                  ? `${formatDistance(place.distanceFromCityMeters)} do centro`
                  : null,
                price ? `Entrada ${price}` : null,
                place.rating !== null ? `Nota ${place.rating.toLocaleString('pt-BR')}` : null,
                place.priceLevel ? '$'.repeat(place.priceLevel) : null,
              ].filter(Boolean);
              return (
                <li key={place.id} className="flex items-center gap-3 px-3 py-3 sm:px-4">
                  <CategoryIcon
                    icon={category?.icon ?? 'map-pin'}
                    color={category?.color ?? '#5B6B6C'}
                  />
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => onEdit(place)}
                  >
                    <span className="block truncate font-semibold">{place.name}</span>
                    <span className="block truncate text-[13px] text-ink-soft">
                      {details.join(', ')}
                    </span>
                  </button>
                  {place.website ? (
                    <a
                      href={place.website}
                      target="_blank"
                      rel="noreferrer"
                      className="hidden size-9 place-items-center rounded-md text-ink-soft hover:bg-paper-deep sm:grid"
                      aria-label={`Site de ${place.name}`}
                    >
                      <ExternalLink className="size-4" />
                    </a>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={place.isFavorite ? 'Remover dos favoritos' : 'Marcar como favorito'}
                    aria-pressed={place.isFavorite}
                    onClick={() => m.update.mutate({ id: place.id, isFavorite: !place.isFavorite })}
                  >
                    <Star className={cn(place.isFavorite && 'fill-trail text-trail')} aria-hidden />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={`Ações para ${place.name}`}>
                        <MoreHorizontal aria-hidden />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => onEdit(place)}>
                        <Pencil aria-hidden />
                        Editar
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="text-xs text-ink-soft">
                        Listas
                      </DropdownMenuLabel>
                      {(lists.data ?? []).map((list) => {
                        const inList = place.listIds.includes(list.id);
                        return (
                          <DropdownMenuItem
                            key={list.id}
                            onSelect={() =>
                              m.toggleList.mutate({
                                listId: list.id,
                                placeId: place.id,
                                add: !inList,
                              })
                            }
                          >
                            <span
                              className="grid size-4 place-items-center rounded border border-contour text-[10px]"
                              style={
                                inList
                                  ? {
                                      backgroundColor: list.color,
                                      borderColor: list.color,
                                      color: 'white',
                                    }
                                  : undefined
                              }
                            >
                              {inList ? '✓' : ''}
                            </span>
                            {list.name}
                          </DropdownMenuItem>
                        );
                      })}
                      <DropdownMenuItem
                        onSelect={() => setNewList({ open: true, name: '', forPlace: place.id })}
                      >
                        <ListPlus aria-hidden />
                        Nova lista com este lugar
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-danger" onSelect={() => setRemoving(place)}>
                        <Trash2 aria-hidden />
                        Excluir
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog
        open={newList.open}
        onOpenChange={(open) => setNewList((s) => ({ ...s, open }))}
        title="Nova lista"
        description="Agrupe lugares do jeito que quiser: imperdíveis, dias de chuva, compras."
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewList({ open: false, name: '' })}>
              Cancelar
            </Button>
            <Button
              disabled={!newList.name.trim()}
              loading={m.createList.isPending}
              onClick={async () => {
                const list = await m.createList.mutateAsync({ name: newList.name.trim() });
                if (newList.forPlace)
                  await m.toggleList.mutateAsync({
                    listId: list.id,
                    placeId: newList.forPlace,
                    add: true,
                  });
                toast.success(`Lista "${list.name}" criada.`);
                setNewList({ open: false, name: '' });
              }}
            >
              Criar lista
            </Button>
          </>
        }
      >
        <Field label="Nome da lista">
          <Input
            value={newList.name}
            onChange={(e) => setNewList((s) => ({ ...s, name: e.target.value }))}
            autoFocus
          />
        </Field>
      </Dialog>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Excluir ${removing?.name}?`}
        description="O lugar sai da viagem e de todas as listas."
        confirmLabel="Excluir"
        loading={m.remove.isPending}
        onConfirm={() =>
          removing && m.remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })
        }
      />
    </div>
  );
}
