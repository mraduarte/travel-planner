import type { TripDetail } from '@travel/contracts';
import { Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toastError } from '@/lib/toast-error';
import { useActivityMutations } from './api';

/** Anota atividades em sequência, sem dia: digite, Enter, próxima. */
export function QuickAdd({ trip }: { trip: TripDetail }) {
  const m = useActivityMutations(trip.id);
  const cities = trip.destinations.flatMap((c) => c.cities);
  const [name, setName] = useState('');
  const [cityId, setCityId] = useState(cities.length === 1 ? cities[0]!.id : '');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = name.trim();
    if (!value) return;
    m.create.mutate(
      { name: value, dayIndex: null, cityId: cityId || null, status: 'WANT_TO_VISIT' },
      { onSuccess: () => setName(''), onError: (error) => toastError(error) },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-2" aria-label="Adicionar atividade sem dia">
      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Galleria Borghese"
          aria-label="Nome da atividade"
          className="h-10"
        />
        <Button
          type="submit"
          size="icon"
          className="size-10 shrink-0"
          aria-label="Adicionar"
          loading={m.create.isPending}
        >
          <Plus aria-hidden />
        </Button>
      </div>
      {cities.length > 1 ? (
        <Select
          value={cityId}
          onChange={(e) => setCityId(e.target.value)}
          aria-label="Cidade"
          className="h-10 text-sm"
        >
          <option value="">Cidade: qualquer uma</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              Cidade: {c.name}
            </option>
          ))}
        </Select>
      ) : null}
    </form>
  );
}
