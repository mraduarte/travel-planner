import * as Popover from '@radix-ui/react-popover';
import { Command } from 'cmdk';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useCountries } from '@/features/trips/api/hooks';

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export function CountryPicker({
  exclude,
  onPick,
  disabled,
}: {
  exclude: string[];
  onPick: (code: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const countries = useCountries();
  const available = (countries.data ?? []).filter((c) => !exclude.includes(c.code));

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button disabled={disabled}>
          <Plus aria-hidden />
          Adicionar país
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          className="z-50 w-[min(92vw,340px)] overflow-hidden rounded-[var(--radius-control)] border border-contour bg-white shadow-[0_16px_40px_-16px_rgba(15,36,38,0.4)]"
        >
          <Command
            label="Escolher país"
            filter={(value: string, search: string) =>
              normalize(value).includes(normalize(search)) ? 1 : 0
            }
          >
            <Command.Input
              autoFocus
              placeholder="Buscar país"
              className="h-11 w-full border-b border-contour px-3.5 text-[15px] outline-none placeholder:text-ink-soft/60"
            />
            <Command.List className="max-h-72 overflow-y-auto p-1.5">
              <Command.Empty className="px-3 py-6 text-center text-sm text-ink-soft">
                {countries.isPending ? 'Carregando países' : 'Nenhum país encontrado'}
              </Command.Empty>
              {available.map((country) => (
                <Command.Item
                  key={country.code}
                  value={`${country.name} ${country.code}`}
                  onSelect={() => {
                    onPick(country.code);
                    setOpen(false);
                  }}
                  className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm data-[selected=true]:bg-paper-deep"
                >
                  <span className="text-lg leading-none">{country.flag}</span>
                  <span className="flex-1">{country.name}</span>
                  <span className="text-xs text-ink-soft">
                    {country.currencies.map((c) => c.code).join(', ')}
                  </span>
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
