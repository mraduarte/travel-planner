import type { TripCity, TripCountry } from '@travel/contracts';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ApiRequestError } from '@/lib/api';

const orNull = (v: string) => (v.trim() === '' ? null : v.trim());
const intOrNull = (v: string) => (v.trim() === '' ? null : Number.parseInt(v, 10));

function fieldError(error: unknown, path: string): string | undefined {
  if (!(error instanceof ApiRequestError)) return undefined;
  return error.body.errors?.find((e) => e.path === path)?.message;
}

interface CityDialogProps {
  city: TripCity | null;
  countries: TripCountry[];
  onClose: () => void;
  onSave: (values: {
    name: string;
    arrivalDate: string | null;
    departureDate: string | null;
    plannedNights: number | null;
    budgetAmount: string | null;
    notes: string | null;
    countryId: string;
  }) => Promise<void>;
}

export function CityDialog({ city, countries, onClose, onSave }: CityDialogProps) {
  const [form, setForm] = useState({
    name: '',
    arrivalDate: '',
    departureDate: '',
    plannedNights: '',
    budgetAmount: '',
    notes: '',
    countryId: '',
  });
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (city) {
      setError(null);
      setForm({
        name: city.name,
        arrivalDate: city.arrivalDate ?? '',
        departureDate: city.departureDate ?? '',
        plannedNights: city.plannedNights?.toString() ?? '',
        budgetAmount: city.budgetAmount ?? '',
        notes: city.notes ?? '',
        countryId: city.tripCountryId,
      });
    }
  }, [city]);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const datesSet = form.arrivalDate !== '' && form.departureDate !== '';

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: form.name.trim(),
        arrivalDate: orNull(form.arrivalDate),
        departureDate: orNull(form.departureDate),
        plannedNights: intOrNull(form.plannedNights),
        budgetAmount: orNull(form.budgetAmount),
        notes: orNull(form.notes),
        countryId: form.countryId,
      });
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={city !== null}
      onOpenChange={(open) => !open && onClose()}
      title={`Editar ${city?.name ?? 'cidade'}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit} loading={saving} disabled={form.name.trim() === ''}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Nome" error={fieldError(error, 'name')}>
            <Input value={form.name} onChange={set('name')} />
          </Field>
        </div>
        <Field label="Chegada" error={fieldError(error, 'arrivalDate')}>
          <Input type="date" value={form.arrivalDate} onChange={set('arrivalDate')} />
        </Field>
        <Field label="Saída" error={fieldError(error, 'departureDate')}>
          <Input type="date" value={form.departureDate} onChange={set('departureDate')} />
        </Field>
        <Field
          label="Noites"
          error={fieldError(error, 'plannedNights')}
          hint={datesSet ? 'Calculado pelas datas' : 'Use se ainda não tem datas'}
        >
          <Input
            type="number"
            min={0}
            inputMode="numeric"
            value={form.plannedNights}
            onChange={set('plannedNights')}
            disabled={datesSet}
          />
        </Field>
        <Field label="Orçamento da cidade" error={fieldError(error, 'budgetAmount')}>
          <Input inputMode="decimal" value={form.budgetAmount} onChange={set('budgetAmount')} />
        </Field>
        {countries.length > 1 ? (
          <div className="sm:col-span-2">
            <Field label="País">
              <Select value={form.countryId} onChange={set('countryId')}>
                {countries.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.flag} {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : null}
        <div className="sm:col-span-2">
          <Field label="Observações" error={fieldError(error, 'notes')}>
            <Textarea
              rows={3}
              value={form.notes}
              onChange={set('notes')}
              placeholder="Hospedagem, ideias, lembretes"
            />
          </Field>
        </div>
      </div>
    </Dialog>
  );
}

interface CountryDialogProps {
  country: TripCountry | null;
  onClose: () => void;
  onSave: (values: {
    arrivalDate: string | null;
    departureDate: string | null;
    plannedDays: number | null;
    budgetAmount: string | null;
    notes: string | null;
  }) => Promise<void>;
}

export function CountryDialog({ country, onClose, onSave }: CountryDialogProps) {
  const [form, setForm] = useState({
    arrivalDate: '',
    departureDate: '',
    plannedDays: '',
    budgetAmount: '',
    notes: '',
  });
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (country) {
      setError(null);
      setForm({
        arrivalDate: country.arrivalDate ?? '',
        departureDate: country.departureDate ?? '',
        plannedDays: country.plannedDays?.toString() ?? '',
        budgetAmount: country.budgetAmount ?? '',
        notes: country.notes ?? '',
      });
    }
  }, [country]);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave({
        arrivalDate: orNull(form.arrivalDate),
        departureDate: orNull(form.departureDate),
        plannedDays: intOrNull(form.plannedDays),
        budgetAmount: orNull(form.budgetAmount),
        notes: orNull(form.notes),
      });
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={country !== null}
      onOpenChange={(open) => !open && onClose()}
      title={country ? `${country.flag} ${country.name}` : 'País'}
      description={
        country
          ? `Moeda: ${country.currencies.join(', ') || 'não informada'}. Idiomas: ${country.languages.join(', ') || 'não informados'}.`
          : undefined
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit} loading={saving}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Chegada" error={fieldError(error, 'arrivalDate')}>
          <Input type="date" value={form.arrivalDate} onChange={set('arrivalDate')} />
        </Field>
        <Field label="Saída" error={fieldError(error, 'departureDate')}>
          <Input type="date" value={form.departureDate} onChange={set('departureDate')} />
        </Field>
        <Field label="Dias no país" error={fieldError(error, 'plannedDays')}>
          <Input
            type="number"
            min={1}
            inputMode="numeric"
            value={form.plannedDays}
            onChange={set('plannedDays')}
          />
        </Field>
        <Field label="Orçamento estimado" error={fieldError(error, 'budgetAmount')}>
          <Input inputMode="decimal" value={form.budgetAmount} onChange={set('budgetAmount')} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Observações" error={fieldError(error, 'notes')}>
            <Textarea
              rows={3}
              value={form.notes}
              onChange={set('notes')}
              placeholder="Visto, vacinas, tomadas, gorjetas"
            />
          </Field>
        </div>
      </div>
    </Dialog>
  );
}
