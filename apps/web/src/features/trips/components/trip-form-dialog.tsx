import { zodResolver } from '@hookform/resolvers/zod';
import {
  createTripSchema,
  type TripDetail,
  travelStyleLabels,
  tripStatusLabels,
} from '@travel/contracts';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { applyApiErrors } from '@/features/auth/apply-api-errors';
import { useCreateTrip, useUpdateTrip } from '../api/hooks';

type FormValues = z.input<typeof createTripSchema>;

const COMMON_CURRENCIES = [
  'BRL',
  'EUR',
  'USD',
  'GBP',
  'ARS',
  'CLP',
  'JPY',
  'CHF',
  'MXN',
  'CAD',
  'AUD',
];

function toForm(trip?: TripDetail): FormValues {
  return {
    name: trip?.name ?? '',
    description: trip?.description ?? '',
    coverImageUrl: trip?.coverImageUrl ?? '',
    startDate: trip?.startDate ?? '',
    endDate: trip?.endDate ?? '',
    plannedDays: trip?.plannedDays ?? undefined,
    travelers: trip?.travelers ?? 1,
    budgetAmount: trip?.budgetAmount ?? '',
    currency: trip?.currency ?? 'BRL',
    travelStyle: trip?.travelStyle ?? null,
    status: trip?.status ?? 'PLANNING',
    notes: trip?.notes ?? '',
  };
}

/** Campos vazios do formulário viram null para a API. */
function toPayload(values: FormValues) {
  const blank = (v: unknown) => (v === '' || v === undefined || Number.isNaN(v) ? null : v);
  return {
    ...values,
    startDate: blank(values.startDate) as string | null,
    endDate: blank(values.endDate) as string | null,
    plannedDays: blank(values.plannedDays) as number | null,
    budgetAmount: blank(values.budgetAmount) as string | null,
    travelStyle: blank(values.travelStyle) as FormValues['travelStyle'],
  };
}

interface TripFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Sem viagem = criação (formulário curto). Com viagem = edição completa. */
  trip?: TripDetail;
}

export function TripFormDialog({ open, onOpenChange, trip }: TripFormDialogProps) {
  const navigate = useNavigate();
  const createTrip = useCreateTrip();
  const updateTrip = useUpdateTrip(trip?.id ?? '');
  const editing = Boolean(trip);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(createTripSchema), defaultValues: toForm(trip) });

  useEffect(() => {
    if (open) reset(toForm(trip));
  }, [open, trip, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const payload = toPayload(values);
      if (trip) {
        await updateTrip.mutateAsync(payload);
        toast.success('Viagem atualizada.');
        onOpenChange(false);
      } else {
        const created = await createTrip.mutateAsync(payload);
        onOpenChange(false);
        navigate(`/viagens/${created.id}/destinos`);
      }
    } catch (error) {
      const message = applyApiErrors(
        error,
        setError,
        Object.keys(toForm()) as (keyof FormValues)[],
      );
      if (message) toast.error(message);
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size={editing ? 'lg' : 'md'}
      title={editing ? 'Editar viagem' : 'Nova viagem'}
      description={
        editing ? undefined : 'Só o nome é obrigatório. O resto você completa quando souber.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="trip-form" loading={isSubmitting}>
            {editing ? 'Salvar alterações' : 'Criar viagem'}
          </Button>
        </>
      }
    >
      <form id="trip-form" onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Nome" error={errors.name?.message}>
            <Input placeholder="Ex.: Europa em maio" autoFocus {...register('name')} />
          </Field>
        </div>
        <Field label="Início" error={errors.startDate?.message} hint="Opcional">
          <Input type="date" {...register('startDate')} />
        </Field>
        <Field label="Fim" error={errors.endDate?.message} hint="Opcional">
          <Input type="date" {...register('endDate')} />
        </Field>
        <Field label="Moeda de referência" error={errors.currency?.message}>
          <Select {...register('currency')}>
            {COMMON_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Viajantes" error={errors.travelers?.message}>
          <Input
            type="number"
            min={1}
            inputMode="numeric"
            {...register('travelers', { valueAsNumber: true })}
          />
        </Field>

        {editing ? (
          <>
            <Field
              label="Dias planejados"
              error={errors.plannedDays?.message}
              hint="Use se ainda não tem datas"
            >
              <Input
                type="number"
                min={1}
                inputMode="numeric"
                {...register('plannedDays', { valueAsNumber: true })}
              />
            </Field>
            <Field label="Orçamento total" error={errors.budgetAmount?.message}>
              <Input inputMode="decimal" placeholder="Ex.: 25000" {...register('budgetAmount')} />
            </Field>
            <Field label="Estilo da viagem" error={errors.travelStyle?.message}>
              <Select {...register('travelStyle')}>
                <option value="">Não definido</option>
                {Object.entries(travelStyleLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status" error={errors.status?.message}>
              <Select {...register('status')}>
                {Object.entries(tripStatusLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <Field
                label="Foto de capa"
                error={errors.coverImageUrl?.message}
                hint="Link de uma imagem. Sem link, usamos uma arte gerada."
              >
                <Input type="url" placeholder="https://" {...register('coverImageUrl')} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Descrição" error={errors.description?.message}>
                <Textarea rows={3} {...register('description')} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Observações" error={errors.notes?.message}>
                <Textarea rows={3} {...register('notes')} />
              </Field>
            </div>
          </>
        ) : null}
      </form>
    </Dialog>
  );
}
