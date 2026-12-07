import {
  priceSourceLabels,
  type TransportLeg,
  transportModeLabels,
  type TransportOption,
  type TripDetail,
} from '@travel/contracts';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { MoneyField } from '@/components/ui/money-field';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ApiRequestError } from '@/lib/api';
import { useTransportMutations } from './api';

type Errors = Record<string, string>;

function handleError(error: unknown, setErrors: (e: Errors) => void) {
  if (error instanceof ApiRequestError && error.body.errors?.length) {
    setErrors(Object.fromEntries(error.body.errors.map((e) => [e.path, e.message])));
  } else {
    toast.error(error instanceof ApiRequestError ? error.message : 'Não foi possível salvar.');
  }
}

const emptyOption = {
  mode: 'TRAIN',
  company: '',
  departureTime: '',
  arrivalTime: '',
  durationMinutes: '',
  price: '',
  currency: '',
  priceUnit: 'PER_PERSON',
  priceSource: 'MANUAL',
  bookingUrl: '',
  notes: '',
};

export function OptionDialog({
  open,
  onOpenChange,
  trip,
  leg,
  option,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: TripDetail;
  leg: TransportLeg | null;
  option: TransportOption | null;
}) {
  const m = useTransportMutations(trip.id);
  const [form, setForm] = useState(emptyOption);
  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      option
        ? {
            mode: option.mode,
            company: option.company ?? '',
            departureTime: option.departureTime ?? '',
            arrivalTime: option.arrivalTime ?? '',
            durationMinutes: option.durationMinutes?.toString() ?? '',
            price: option.price ?? '',
            currency: option.currency ?? trip.currency,
            priceUnit: option.priceUnit,
            priceSource: option.priceSource,
            bookingUrl: option.bookingUrl ?? '',
            notes: option.notes ?? '',
          }
        : { ...emptyOption, currency: trip.currency },
    );
  }, [open, option, trip.currency]);

  const set = (key: keyof typeof emptyOption) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async () => {
    if (!leg) return;
    const payload = {
      mode: form.mode as TransportOption['mode'],
      company: form.company.trim() || null,
      departureTime: form.departureTime,
      arrivalTime: form.arrivalTime,
      durationMinutes: form.durationMinutes,
      price: form.price.replace(',', '.'),
      currency: form.price.trim() ? form.currency.toUpperCase() : null,
      priceUnit: form.priceUnit as TransportOption['priceUnit'],
      priceSource: form.priceSource as TransportOption['priceSource'],
      bookingUrl: form.bookingUrl.trim(),
      notes: form.notes.trim() || null,
    };
    try {
      if (option)
        await m.updateOption.mutateAsync({ legId: leg.id, optionId: option.id, ...payload });
      else await m.createOption.mutateAsync({ legId: leg.id, ...payload });
      toast.success(option ? 'Opção atualizada.' : 'Opção salva.');
      onOpenChange(false);
    } catch (error) {
      handleError(error, setErrors);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        option ? 'Editar opção' : `Nova opção: ${leg?.fromName ?? ''} para ${leg?.toName ?? ''}`
      }
      description={option ? undefined : 'Anote o que você encontrou: empresa, horário e preço.'}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={submit} loading={m.createOption.isPending || m.updateOption.isPending}>
            {option ? 'Salvar alterações' : 'Salvar opção'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Meio de transporte" error={errors.mode}>
          <Select value={form.mode} onChange={set('mode')}>
            {Object.entries(transportModeLabels).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Empresa" error={errors.company}>
          <Input
            value={form.company}
            onChange={set('company')}
            placeholder="Trenitalia, Italo, FlixBus"
          />
        </Field>
        <div className="grid grid-cols-3 gap-3 sm:col-span-2">
          <Field label="Saída" error={errors.departureTime}>
            <Input type="time" value={form.departureTime} onChange={set('departureTime')} />
          </Field>
          <Field label="Chegada" error={errors.arrivalTime}>
            <Input type="time" value={form.arrivalTime} onChange={set('arrivalTime')} />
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
        <MoneyField
          label="Preço"
          error={errors.price ?? errors.currency}
          amount={form.price}
          currency={form.currency}
          onAmount={set('price')}
          onCurrency={set('currency')}
        />
        <Field label="O preço é" error={errors.priceUnit}>
          <Select value={form.priceUnit} onChange={set('priceUnit')}>
            <option value="PER_PERSON">Por pessoa</option>
            <option value="TOTAL">Total do grupo</option>
          </Select>
        </Field>
        <Field label="Origem do preço" error={errors.priceSource}>
          <Select value={form.priceSource} onChange={set('priceSource')}>
            {(['MANUAL', 'ESTIMATE', 'CONFIRMED'] as const).map((v) => (
              <option key={v} value={v}>
                {priceSourceLabels[v]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Link de compra" error={errors.bookingUrl}>
          <Input
            type="url"
            value={form.bookingUrl}
            onChange={set('bookingUrl')}
            placeholder="https://"
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Observações" error={errors.notes}>
            <Textarea
              rows={2}
              value={form.notes}
              onChange={set('notes')}
              placeholder="Classe, bagagem, estação"
            />
          </Field>
        </div>
      </div>
    </Dialog>
  );
}

export function CustomLegDialog({
  open,
  onOpenChange,
  trip,
  kind,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: TripDetail;
  kind: 'START' | 'END';
}) {
  const m = useTransportMutations(trip.id);
  const cities = trip.destinations.flatMap((c) => c.cities);
  const [form, setForm] = useState({ fromName: '', toName: '', date: '' });
  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      kind === 'START'
        ? { fromName: '', toName: cities[0]?.name ?? '', date: '' }
        : { fromName: cities.at(-1)?.name ?? '', toName: '', date: '' },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind]);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async () => {
    try {
      await m.createLeg.mutateAsync({ kind, ...form });
      toast.success(kind === 'START' ? 'Trecho de ida adicionado.' : 'Trecho de volta adicionado.');
      onOpenChange(false);
    } catch (error) {
      handleError(error, setErrors);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={kind === 'START' ? 'Trecho de ida' : 'Trecho de volta'}
      description={
        kind === 'START'
          ? 'Da sua cidade até o primeiro destino.'
          : 'Do último destino de volta para casa.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={submit}
            loading={m.createLeg.isPending}
            disabled={!form.fromName.trim() || !form.toName.trim()}
          >
            Adicionar trecho
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="De" error={errors.fromName}>
          <Input
            value={form.fromName}
            onChange={set('fromName')}
            placeholder="São Paulo"
            autoFocus
          />
        </Field>
        <Field label="Para" error={errors.toName}>
          <Input value={form.toName} onChange={set('toName')} />
        </Field>
        <Field
          label="Data"
          error={errors.date}
          hint={kind === 'START' ? 'Vazio: início da viagem.' : 'Vazio: fim da viagem.'}
        >
          <Input type="date" value={form.date} onChange={set('date')} />
        </Field>
      </div>
    </Dialog>
  );
}
