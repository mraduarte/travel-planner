import type { Place, PlaceCategory, TripCity } from '@travel/contracts';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ApiRequestError } from '@/lib/api';
import { usePlaceMutations } from './api';

const empty = {
  name: '',
  categoryId: '',
  cityId: '',
  address: '',
  website: '',
  bookingUrl: '',
  photoUrl: '',
  openingHours: '',
  entryPrice: '',
  entryCurrency: '',
  visitMinutes: '',
  rating: '',
  priceLevel: '',
  description: '',
  notes: '',
};

type FormState = typeof empty;

function fromPlace(place: Place | null, defaults: Partial<FormState>): FormState {
  if (!place) return { ...empty, ...defaults };
  return {
    name: place.name,
    categoryId: place.categoryId,
    cityId: place.cityId ?? '',
    address: place.address ?? '',
    website: place.website ?? '',
    bookingUrl: place.bookingUrl ?? '',
    photoUrl: place.photoUrl ?? '',
    openingHours: place.openingHours ?? '',
    entryPrice: place.entryPrice ?? '',
    entryCurrency: place.entryCurrency ?? '',
    visitMinutes: place.visitMinutes?.toString() ?? '',
    rating: place.rating?.toString() ?? '',
    priceLevel: place.priceLevel?.toString() ?? '',
    description: place.description ?? '',
    notes: place.notes ?? '',
  };
}

interface PlaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  place: Place | null;
  categories: PlaceCategory[];
  cities: TripCity[];
  defaultCurrency: string;
}

export function PlaceDialog({
  open,
  onOpenChange,
  tripId,
  place,
  categories,
  cities,
  defaultCurrency,
}: PlaceDialogProps) {
  const m = usePlaceMutations(tripId);
  const [form, setForm] = useState<FormState>(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setErrors({});
      setForm(
        fromPlace(place, { categoryId: categories[0]?.id ?? '', entryCurrency: defaultCurrency }),
      );
    }
  }, [open, place, categories, defaultCurrency]);

  const set = (key: keyof FormState) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const blank = (v: string) => (v.trim() === '' ? null : v.trim());
  const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));

  const submit = async () => {
    const payload = {
      name: form.name.trim(),
      categoryId: form.categoryId,
      cityId: blank(form.cityId),
      address: blank(form.address),
      website: form.website.trim(),
      bookingUrl: form.bookingUrl.trim(),
      photoUrl: form.photoUrl.trim(),
      openingHours: blank(form.openingHours),
      entryPrice: blank(form.entryPrice),
      entryCurrency: blank(form.entryPrice) ? blank(form.entryCurrency) : null,
      visitMinutes: num(form.visitMinutes),
      rating: num(form.rating),
      priceLevel: num(form.priceLevel),
      description: blank(form.description),
      notes: blank(form.notes),
    };
    try {
      if (place) await m.update.mutateAsync({ id: place.id, ...payload });
      else await m.create.mutateAsync(payload);
      toast.success(place ? 'Lugar atualizado.' : 'Lugar salvo.');
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiRequestError && error.body.errors?.length) {
        setErrors(Object.fromEntries(error.body.errors.map((e) => [e.path, e.message])));
      } else {
        toast.error(error instanceof ApiRequestError ? error.message : 'Não foi possível salvar.');
      }
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={place ? 'Editar lugar' : 'Adicionar lugar'}
      description={
        place
          ? undefined
          : 'Para lugares que você encontrou fora da busca: indicação, blog, rede social.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={submit}
            loading={m.create.isPending || m.update.isPending}
            disabled={!form.name.trim() || !form.categoryId}
          >
            {place ? 'Salvar alterações' : 'Salvar lugar'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Nome" error={errors.name}>
            <Input value={form.name} onChange={set('name')} autoFocus={!place} />
          </Field>
        </div>
        <Field label="Categoria" error={errors.categoryId}>
          <Select value={form.categoryId} onChange={set('categoryId')}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Cidade" error={errors.cityId}>
          <Select value={form.cityId} onChange={set('cityId')}>
            <option value="">Sem cidade</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Endereço" error={errors.address}>
            <Input value={form.address} onChange={set('address')} />
          </Field>
        </div>
        <Field label="Preço de entrada" error={errors.entryPrice} hint="Informado por você">
          <div className="flex gap-2">
            <Input
              inputMode="decimal"
              value={form.entryPrice}
              onChange={set('entryPrice')}
              placeholder="0,00"
            />
            <Input
              className="w-24 uppercase"
              maxLength={3}
              value={form.entryCurrency}
              onChange={set('entryCurrency')}
              aria-label="Moeda do preço"
            />
          </div>
        </Field>
        <Field label="Duração da visita (min)" error={errors.visitMinutes}>
          <Input
            type="number"
            min={0}
            inputMode="numeric"
            value={form.visitMinutes}
            onChange={set('visitMinutes')}
          />
        </Field>
        <Field label="Sua avaliação (0 a 5)" error={errors.rating}>
          <Input inputMode="decimal" value={form.rating} onChange={set('rating')} />
        </Field>
        <Field label="Faixa de preço" error={errors.priceLevel}>
          <Select value={form.priceLevel} onChange={set('priceLevel')}>
            <option value="">Não informada</option>
            <option value="1">$ barato</option>
            <option value="2">$$ moderado</option>
            <option value="3">$$$ caro</option>
            <option value="4">$$$$ muito caro</option>
          </Select>
        </Field>
        <Field label="Horário de funcionamento" error={errors.openingHours}>
          <Input
            value={form.openingHours}
            onChange={set('openingHours')}
            placeholder="Ter a dom, 9h às 19h"
          />
        </Field>
        <Field label="Site oficial" error={errors.website}>
          <Input type="url" value={form.website} onChange={set('website')} placeholder="https://" />
        </Field>
        <Field label="Link de reserva" error={errors.bookingUrl}>
          <Input
            type="url"
            value={form.bookingUrl}
            onChange={set('bookingUrl')}
            placeholder="https://"
          />
        </Field>
        <Field label="Foto" error={errors.photoUrl}>
          <Input
            type="url"
            value={form.photoUrl}
            onChange={set('photoUrl')}
            placeholder="Link da imagem"
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Observações" error={errors.notes}>
            <Textarea
              rows={3}
              value={form.notes}
              onChange={set('notes')}
              placeholder="Por que salvar, o que pedir, melhor horário"
            />
          </Field>
        </div>
      </div>
    </Dialog>
  );
}
