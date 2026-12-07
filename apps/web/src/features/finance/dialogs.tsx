import {
  type BudgetItem,
  budgetUnitLabels,
  costCategoryLabels,
  type Expense,
  priceSourceLabels,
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
import { useFinanceMutations } from './api';

type Errors = Record<string, string>;

async function save(
  run: () => Promise<unknown>,
  setErrors: (e: Errors) => void,
  done: () => void,
  ok: string,
) {
  try {
    await run();
    toast.success(ok);
    done();
  } catch (error) {
    if (error instanceof ApiRequestError && error.body.errors?.length) {
      setErrors(Object.fromEntries(error.body.errors.map((e) => [e.path, e.message])));
    } else {
      toast.error(error instanceof ApiRequestError ? error.message : 'Não foi possível salvar.');
    }
  }
}

function CategorySelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (e: { target: { value: string } }) => void;
}) {
  return (
    <Select value={value} onChange={onChange}>
      {Object.entries(costCategoryLabels).map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </Select>
  );
}

function CitySelect({
  trip,
  value,
  onChange,
}: {
  trip: TripDetail;
  value: string;
  onChange: (e: { target: { value: string } }) => void;
}) {
  return (
    <Select value={value} onChange={onChange}>
      <option value="">Viagem toda (sem cidade)</option>
      {trip.destinations.flatMap((c) =>
        c.cities.map((city) => (
          <option key={city.id} value={city.id}>
            {city.name}
          </option>
        )),
      )}
    </Select>
  );
}

/* ───────────── Custo previsto ───────────── */

const emptyItem = {
  description: '',
  category: 'ACCOMMODATION',
  cityId: '',
  amount: '',
  currency: '',
  unit: 'TOTAL',
  priceSource: 'ESTIMATE',
  notes: '',
};

export function BudgetItemDialog({
  open,
  onOpenChange,
  trip,
  item,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: TripDetail;
  item: BudgetItem | null;
}) {
  const m = useFinanceMutations(trip.id);
  const [form, setForm] = useState(emptyItem);
  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      item
        ? {
            description: item.description,
            category: item.category,
            cityId: item.cityId ?? '',
            amount: item.amount,
            currency: item.currency,
            unit: item.unit,
            priceSource: item.priceSource,
            notes: item.notes ?? '',
          }
        : { ...emptyItem, currency: trip.currency },
    );
  }, [open, item, trip.currency]);

  const set = (key: keyof typeof emptyItem) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = () => {
    const payload = {
      ...form,
      category: form.category as BudgetItem['category'],
      unit: form.unit as BudgetItem['unit'],
      priceSource: form.priceSource as BudgetItem['priceSource'],
      cityId: form.cityId || null,
      currency: form.currency.toUpperCase(),
      notes: form.notes.trim() || null,
    };
    return save(
      () =>
        item
          ? m.updateItem.mutateAsync({ id: item.id, ...payload })
          : m.createItem.mutateAsync(payload),
      setErrors,
      () => onOpenChange(false),
      item ? 'Custo atualizado.' : 'Custo previsto adicionado.',
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={item ? 'Editar custo previsto' : 'Novo custo previsto'}
      description="Hospedagem, seguro, passagens, alimentação: o que você espera gastar fora das atividades."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={submit}
            loading={m.createItem.isPending || m.updateItem.isPending}
            disabled={!form.description.trim() || !form.amount.trim()}
          >
            {item ? 'Salvar alterações' : 'Adicionar custo'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Descrição" error={errors.description}>
            <Input
              value={form.description}
              onChange={set('description')}
              placeholder="Hotel perto de Termini"
            />
          </Field>
        </div>
        <Field label="Categoria" error={errors.category}>
          <CategorySelect value={form.category} onChange={set('category')} />
        </Field>
        <Field label="Cidade" error={errors.cityId}>
          <CitySelect trip={trip} value={form.cityId} onChange={set('cityId')} />
        </Field>
        <MoneyField
          label="Valor"
          error={errors.amount ?? errors.currency}
          amount={form.amount}
          currency={form.currency}
          onAmount={set('amount')}
          onCurrency={set('currency')}
        />
        <Field label="Como contar" error={errors.unit}>
          <Select value={form.unit} onChange={set('unit')}>
            {Object.entries(budgetUnitLabels).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Origem do valor" error={errors.priceSource}>
          <Select value={form.priceSource} onChange={set('priceSource')}>
            {(['ESTIMATE', 'MANUAL', 'CONFIRMED'] as const).map((v) => (
              <option key={v} value={v}>
                {priceSourceLabels[v]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Observações" error={errors.notes}>
            <Textarea rows={2} value={form.notes} onChange={set('notes')} />
          </Field>
        </div>
      </div>
    </Dialog>
  );
}

/* ───────────── Despesa ───────────── */

const today = () => new Date().toISOString().slice(0, 10);
const emptyExpense = {
  description: '',
  category: 'FOOD',
  cityId: '',
  amount: '',
  currency: '',
  date: '',
  amountInTripCurrency: '',
  notes: '',
};

export function ExpenseDialog({
  open,
  onOpenChange,
  trip,
  expense,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: TripDetail;
  expense: Expense | null;
}) {
  const m = useFinanceMutations(trip.id);
  const [form, setForm] = useState(emptyExpense);
  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      expense
        ? {
            description: expense.description,
            category: expense.category,
            cityId: expense.cityId ?? '',
            amount: expense.amount,
            currency: expense.currency,
            date: expense.date,
            amountInTripCurrency:
              expense.conversionSource === 'MANUAL' ? (expense.amountInTripCurrency ?? '') : '',
            notes: expense.notes ?? '',
          }
        : { ...emptyExpense, currency: trip.currency, date: today() },
    );
  }, [open, expense, trip.currency]);

  const set = (key: keyof typeof emptyExpense) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const foreign = form.currency.toUpperCase() !== trip.currency;

  const submit = () => {
    const payload = {
      ...form,
      category: form.category as Expense['category'],
      cityId: form.cityId || null,
      currency: form.currency.toUpperCase(),
      amountInTripCurrency: foreign ? form.amountInTripCurrency : '',
      notes: form.notes.trim() || null,
    };
    return save(
      () =>
        expense
          ? m.updateExpense.mutateAsync({ id: expense.id, ...payload })
          : m.createExpense.mutateAsync(payload),
      setErrors,
      () => onOpenChange(false),
      expense ? 'Despesa atualizada.' : 'Despesa lançada.',
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={expense ? 'Editar despesa' : 'Lançar despesa'}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={submit}
            loading={m.createExpense.isPending || m.updateExpense.isPending}
            disabled={!form.description.trim() || !form.amount.trim() || !form.date}
          >
            {expense ? 'Salvar alterações' : 'Lançar despesa'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Descrição" error={errors.description}>
            <Input
              value={form.description}
              onChange={set('description')}
              placeholder="Jantar em Trastevere"
            />
          </Field>
        </div>
        <MoneyField
          label="Valor pago"
          error={errors.amount ?? errors.currency}
          amount={form.amount}
          currency={form.currency}
          onAmount={set('amount')}
          onCurrency={set('currency')}
        />
        <Field label="Data" error={errors.date}>
          <Input type="date" value={form.date} onChange={set('date')} />
        </Field>
        <Field label="Categoria" error={errors.category}>
          <CategorySelect value={form.category} onChange={set('category')} />
        </Field>
        <Field label="Cidade" error={errors.cityId}>
          <CitySelect trip={trip} value={form.cityId} onChange={set('cityId')} />
        </Field>
        {foreign ? (
          <div className="sm:col-span-2">
            <Field
              label={`Valor cobrado em ${trip.currency} (opcional)`}
              error={errors.amountInTripCurrency}
              hint="Da fatura do cartão, por exemplo. Vazio: convertemos pela cotação do dia e guardamos a taxa usada."
            >
              <Input
                inputMode="decimal"
                value={form.amountInTripCurrency}
                onChange={set('amountInTripCurrency')}
                placeholder="0,00"
              />
            </Field>
          </div>
        ) : null}
        <div className="sm:col-span-2">
          <Field label="Observações" error={errors.notes}>
            <Textarea rows={2} value={form.notes} onChange={set('notes')} />
          </Field>
        </div>
      </div>
    </Dialog>
  );
}
