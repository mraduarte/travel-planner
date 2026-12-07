import {
  type Activity,
  type ActivityStatus,
  activityStatusLabels,
  type ItineraryDay,
  type PlaceCategory,
  type TripDetail,
} from '@travel/contracts';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ApiRequestError } from '@/lib/api';
import { useActivityMutations } from './api';
import { dayLabel } from './days';

const empty = {
  name: '',
  dayIndex: '',
  cityId: '',
  categoryId: '',
  startTime: '',
  endTime: '',
  durationMinutes: '',
  price: '',
  currency: '',
  status: 'PLANNED' as ActivityStatus,
  requiresBooking: false,
  address: '',
  officialUrl: '',
  notes: '',
};
type FormState = typeof empty;

function fromActivity(a: Activity): FormState {
  return {
    name: a.name,
    dayIndex: a.dayIndex?.toString() ?? '',
    cityId: a.cityId ?? '',
    categoryId: a.categoryId ?? '',
    startTime: a.startTime ?? '',
    endTime: a.endTime ?? '',
    durationMinutes: a.durationMinutes?.toString() ?? '',
    price: a.price ?? '',
    currency: a.currency ?? '',
    status: a.status,
    requiresBooking: a.requiresBooking,
    address: a.address ?? '',
    officialUrl: a.officialUrl ?? '',
    notes: a.notes ?? '',
  };
}

interface ActivityDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: TripDetail;
  days: ItineraryDay[];
  categories: PlaceCategory[];
  activity: Activity | null;
  /** Dia sugerido ao criar. */
  defaultDay?: number | null;
}

export function ActivityDialog({
  open,
  onOpenChange,
  trip,
  days,
  categories,
  activity,
  defaultDay = null,
}: ActivityDialogProps) {
  const m = useActivityMutations(trip.id);
  const [form, setForm] = useState<FormState>(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const cities = trip.destinations.flatMap((c) => c.cities);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (activity) {
      setForm(fromActivity(activity));
    } else {
      const day = days.find((d) => d.index === defaultDay);
      setForm({
        ...empty,
        dayIndex: defaultDay?.toString() ?? '',
        cityId: day?.cityIds.at(-1) ?? '',
        currency: trip.currency,
      });
    }
  }, [open, activity, defaultDay, days, trip.currency]);

  const set = (key: keyof FormState) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const blank = (v: string) => (v.trim() === '' ? null : v.trim());

  const submit = async () => {
    const payload = {
      name: form.name.trim(),
      dayIndex: form.dayIndex === '' ? null : Number(form.dayIndex),
      cityId: blank(form.cityId),
      categoryId: blank(form.categoryId),
      startTime: form.startTime,
      endTime: form.endTime,
      durationMinutes: form.durationMinutes,
      price: form.price.replace(',', '.'),
      currency: blank(form.price) ? blank(form.currency)?.toUpperCase() : null,
      status: form.status,
      requiresBooking: form.requiresBooking,
      address: blank(form.address),
      officialUrl: form.officialUrl.trim(),
      notes: blank(form.notes),
    };
    try {
      if (activity) await m.update.mutateAsync({ id: activity.id, ...payload });
      else await m.create.mutateAsync(payload);
      toast.success(activity ? 'Atividade atualizada.' : 'Atividade adicionada.');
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
      title={activity ? 'Editar atividade' : 'Nova atividade'}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={submit}
            loading={m.create.isPending || m.update.isPending}
            disabled={!form.name.trim()}
          >
            {activity ? 'Salvar alterações' : 'Adicionar atividade'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Nome" error={errors.name}>
            <Input value={form.name} onChange={set('name')} autoFocus={!activity} />
          </Field>
        </div>
        <Field label="Dia" error={errors.dayIndex}>
          <Select value={form.dayIndex} onChange={set('dayIndex')}>
            <option value="">Sem data definida</option>
            {days.map((d) => (
              <option key={d.index} value={d.index}>
                {dayLabel(d)}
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
        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
          <Field label="Início" error={errors.startTime}>
            <Input type="time" value={form.startTime} onChange={set('startTime')} />
          </Field>
          <Field label="Término" error={errors.endTime}>
            <Input type="time" value={form.endTime} onChange={set('endTime')} />
          </Field>
          <Field label="Duração (min)" error={errors.durationMinutes}>
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              value={form.durationMinutes}
              onChange={set('durationMinutes')}
            />
          </Field>
        </div>
        <Field label="Status" error={errors.status}>
          <Select value={form.status} onChange={set('status')}>
            {Object.entries(activityStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Categoria" error={errors.categoryId}>
          <Select value={form.categoryId} onChange={set('categoryId')}>
            <option value="">Sem categoria</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Preço"
          error={errors.price}
          hint={
            activity?.priceSource && activity.priceSource !== 'MANUAL'
              ? undefined
              : 'Informado por você'
          }
        >
          <div className="flex gap-2">
            <Input
              inputMode="decimal"
              value={form.price}
              onChange={set('price')}
              placeholder="0,00"
            />
            <Input
              className="w-24 uppercase"
              maxLength={3}
              value={form.currency}
              onChange={set('currency')}
              aria-label="Moeda do preço"
            />
          </div>
        </Field>
        <label className="flex items-center gap-2.5 self-end pb-3 text-[15px]">
          <input
            type="checkbox"
            className="size-4 accent-fjord"
            checked={form.requiresBooking}
            onChange={(e) => setForm((f) => ({ ...f, requiresBooking: e.target.checked }))}
          />
          Precisa de reserva
        </label>
        <div className="sm:col-span-2">
          <Field label="Endereço" error={errors.address}>
            <Input value={form.address} onChange={set('address')} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Link oficial ou de reserva" error={errors.officialUrl}>
            <Input
              type="url"
              value={form.officialUrl}
              onChange={set('officialUrl')}
              placeholder="https://"
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Observações" error={errors.notes}>
            <Textarea rows={3} value={form.notes} onChange={set('notes')} />
          </Field>
        </div>
      </div>
    </Dialog>
  );
}
