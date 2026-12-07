import type { GeoResult } from '@travel/contracts';
import { LoaderCircle, MapPin, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { useGeoSearch } from '@/features/trips/api/hooks';
import { ApiRequestError } from '@/lib/api';
import { useDebounced } from '@/lib/use-debounced';

interface CitySearchProps {
  countryCode: string;
  onPick: (city: {
    name: string;
    lat: number | null;
    lng: number | null;
    providerRef: string | null;
  }) => void;
  busy?: boolean;
}

/** Busca cidades no OpenStreetMap; se a busca falhar, permite adicionar só pelo nome. */
export function CitySearch({ countryCode, onPick, busy }: CitySearchProps) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const debounced = useDebounced(text);
  const search = useGeoSearch(debounced, countryCode);
  const listId = useId();
  const name = text.trim();

  const pick = (city: Parameters<CitySearchProps['onPick']>[0]) => {
    onPick(city);
    setText('');
    setOpen(false);
  };

  const providerDown =
    search.error instanceof ApiRequestError && search.error.code === 'PROVIDER_UNAVAILABLE';
  const results = search.data?.results ?? [];

  return (
    <div className="relative">
      <div className="relative">
        <MapPin
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
          aria-hidden
        />
        <Input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Adicionar cidade"
          className="h-10 pl-9"
          role="combobox"
          aria-expanded={open && name.length >= 2}
          aria-controls={listId}
          aria-autocomplete="list"
          disabled={busy}
        />
        {search.isFetching || busy ? (
          <LoaderCircle
            className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-ink-soft"
            aria-hidden
          />
        ) : null}
      </div>
      {open && name.length >= 2 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1.5 w-full overflow-hidden rounded-[var(--radius-control)] border border-contour bg-white p-1.5 shadow-[0_16px_40px_-16px_rgba(15,36,38,0.4)]"
        >
          {results.map((city: GeoResult) => (
            <li key={city.providerRef} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  pick({
                    name: city.name,
                    lat: city.lat,
                    lng: city.lng,
                    providerRef: city.providerRef,
                  })
                }
                className="flex w-full flex-col items-start rounded-md px-2.5 py-2 text-left hover:bg-paper-deep"
              >
                <span className="text-sm font-medium">{city.name}</span>
                <span className="line-clamp-1 text-xs text-ink-soft">{city.displayName}</span>
              </button>
            </li>
          ))}
          {providerDown ? (
            <li className="px-2.5 py-2 text-xs text-ink-soft">
              A busca de cidades está indisponível agora.
            </li>
          ) : search.isSuccess && results.length === 0 && !search.isFetching ? (
            <li className="px-2.5 py-2 text-xs text-ink-soft">
              Nenhuma cidade encontrada neste país.
            </li>
          ) : null}
          <li role="option" aria-selected={false} className="mt-1 border-t border-contour pt-1">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick({ name, lat: null, lng: null, providerRef: null })}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-paper-deep"
            >
              <Plus className="size-4 text-ink-soft" aria-hidden />
              Adicionar "{name}" sem localização
            </button>
          </li>
          {search.data?.results.length ? (
            <li className="px-2.5 pb-1 pt-2 text-[11px] text-ink-soft">
              Dados © colaboradores do OpenStreetMap
              {search.data.meta.stale ? ', resultado salvo anteriormente' : ''}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
