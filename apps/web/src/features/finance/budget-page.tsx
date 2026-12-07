import {
  type BudgetItem,
  budgetUnitLabels,
  costCategoryLabels,
  type Expense,
  priceSourceLabels,
  type PriceSource,
} from '@travel/contracts';
import { AlertTriangle, MoreHorizontal, Pencil, Plus, ReceiptText, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { QueryError } from '@/components/ui/query-error';
import { Skeleton } from '@/components/ui/skeleton';
import { useTripContext } from '@/features/trips/trip-layout';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { money, useBudget, useBudgetItems, useExpenses, useFinanceMutations } from './api';
import { CurrencyConverter } from './converter';
import { BudgetItemDialog, ExpenseDialog } from './dialogs';

/** Cores validadas para leitura com daltonismo: estimado (azul) e gasto (âmbar). */
export const SERIES = { estimated: '#2f6fb0', spent: '#c47f12' };

function RowMenu({
  label,
  onEdit,
  onRemove,
}: {
  label: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8" aria-label={`Ações de ${label}`}>
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil aria-hidden />
          Editar
        </DropdownMenuItem>
        <DropdownMenuItem className="text-danger" onSelect={onRemove}>
          <Trash2 aria-hidden />
          Excluir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Bar({
  value,
  max,
  color,
  label,
}: {
  value: number;
  max: number;
  color: string;
  label: string;
}) {
  const pct = max > 0 ? Math.max(value > 0 ? 1.5 : 0, (value / max) * 100) : 0;
  return (
    <div className="h-2.5 w-full" title={label}>
      <div className="h-full rounded-r-[4px]" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function BudgetPage() {
  const { trip } = useTripContext();
  const budget = useBudget(trip.id);
  const items = useBudgetItems(trip.id);
  const expenses = useExpenses(trip.id);
  const m = useFinanceMutations(trip.id);
  const [itemDialog, setItemDialog] = useState<{ item: BudgetItem | null } | null>(null);
  const [expenseDialog, setExpenseDialog] = useState<{ expense: Expense | null } | null>(null);
  const [removing, setRemoving] = useState<{
    kind: 'item' | 'expense';
    id: string;
    name: string;
  } | null>(null);
  const cityName = new Map(trip.destinations.flatMap((c) => c.cities).map((c) => [c.id, c.name]));

  if (budget.isError) return <QueryError error={budget.error} onRetry={() => budget.refetch()} />;
  if (budget.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const s = budget.data;
  const cur = s.currency;
  const fmt = (n: number | null) => (n === null ? 'Não definido' : money(n, cur, 0));
  const balance = s.budget !== null ? s.budget - s.estimated : null;
  const maxCategory = Math.max(1, ...s.byCategory.map((c) => Math.max(c.estimated, c.spent)));
  const sources = (Object.entries(s.estimatedBySource) as [PriceSource, number][]).filter(
    ([, v]) => v > 0,
  );

  const stats = [
    {
      label: 'Orçamento definido',
      value: fmt(s.budget),
      note: s.budget === null ? 'Defina em Editar viagem' : null,
    },
    { label: 'Estimado', value: fmt(s.estimated), note: 'Roteiro e custos previstos' },
    { label: 'Gasto até agora', value: fmt(s.spent), note: null },
    {
      label: balance !== null && balance < 0 ? 'Acima do orçamento' : 'Folga no orçamento',
      value: balance !== null ? money(Math.abs(balance), cur, 0) : 'Sem orçamento',
      note: balance !== null ? 'Orçamento menos estimado' : null,
      alert: balance !== null && balance < 0,
    },
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-8">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-contour bg-contour sm:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="bg-white px-4 py-4">
              <dt className="text-[13px] text-ink-soft">{stat.label}</dt>
              <dd
                className={cn(
                  'mt-1 font-display text-[24px] font-semibold leading-tight',
                  stat.alert && 'text-danger',
                )}
              >
                {stat.value}
              </dd>
              {stat.note ? <dd className="mt-1 text-[12px] text-ink-soft">{stat.note}</dd> : null}
            </div>
          ))}
        </dl>

        {s.warnings.length > 0 || s.unconverted.length > 0 ? (
          <ul
            className="space-y-1 rounded-[var(--radius-control)] bg-trail/15 px-4 py-3 text-sm text-trail-700"
            role="status"
          >
            {s.warnings.map((w) => (
              <li key={w} className="flex gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                {w}
              </li>
            ))}
            {s.unconverted.map((u) => (
              <li key={u.id} className="flex gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                {`"${u.name}" (${money(u.amount, u.currency)}) ficou fora dos totais: sem cotação de ${u.currency} agora.`}
              </li>
            ))}
          </ul>
        ) : null}

        <section aria-labelledby="by-city">
          <h2 id="by-city" className="text-xl font-semibold">
            Por cidade
          </h2>
          <div className="mt-3 overflow-x-auto rounded-[var(--radius-panel)] border border-contour bg-white">
            <table className="w-full text-sm">
              <thead className="text-left text-[13px] text-ink-soft">
                <tr className="border-b border-contour">
                  <th className="px-4 py-2.5 font-medium">Cidade</th>
                  <th className="px-4 py-2.5 text-right font-medium">Orçamento</th>
                  <th className="px-4 py-2.5 text-right font-medium">Estimado</th>
                  <th className="px-4 py-2.5 text-right font-medium">Gasto</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {[
                  ...s.cities,
                  { cityId: 'none', name: 'Viagem toda (sem cidade)', budget: null, ...s.noCity },
                ].map((c) => (
                  <tr key={c.cityId} className="border-b border-contour last:border-0">
                    <td className="px-4 py-2.5 font-medium">{c.name}</td>
                    <td className="px-4 py-2.5 text-right text-ink-soft">
                      {c.budget !== null ? money(c.budget, cur, 0) : 'Sem valor'}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-2.5 text-right',
                        c.budget !== null && c.estimated > c.budget && 'font-semibold text-danger',
                      )}
                    >
                      {money(c.estimated, cur, 0)}
                    </td>
                    <td className="px-4 py-2.5 text-right">{money(c.spent, cur, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="by-category">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="by-category" className="text-xl font-semibold">
              Por categoria
            </h2>
            <ul className="flex gap-4 text-[13px] text-ink-soft" aria-label="Legenda">
              <li className="flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-sm"
                  style={{ background: SERIES.estimated }}
                  aria-hidden
                />
                Estimado
              </li>
              <li className="flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-sm"
                  style={{ background: SERIES.spent }}
                  aria-hidden
                />
                Gasto
              </li>
            </ul>
          </div>
          <ul className="mt-3 space-y-3">
            {s.byCategory.map((c) => (
              <li
                key={c.category}
                className="grid grid-cols-[150px_minmax(0,1fr)_120px] items-center gap-3 text-sm"
              >
                <span className="text-ink">{costCategoryLabels[c.category]}</span>
                <div className="space-y-[2px]">
                  <Bar
                    value={c.estimated}
                    max={maxCategory}
                    color={SERIES.estimated}
                    label={`Estimado: ${money(c.estimated, cur)}`}
                  />
                  <Bar
                    value={c.spent}
                    max={maxCategory}
                    color={SERIES.spent}
                    label={`Gasto: ${money(c.spent, cur)}`}
                  />
                </div>
                <span className="text-right text-[13px] tabular-nums text-ink-soft">
                  {money(c.estimated, cur, 0)}
                  <br />
                  {money(c.spent, cur, 0)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="items-title">
          <div className="flex items-center justify-between">
            <div>
              <h2 id="items-title" className="text-xl font-semibold">
                Custos previstos
              </h2>
              <p className="text-sm text-ink-soft">
                Ingressos do roteiro já entram sozinhos. Aqui vai o resto.
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setItemDialog({ item: null })}>
              <Plus aria-hidden />
              Custo
            </Button>
          </div>
          {items.data && items.data.length > 0 ? (
            <ul className="mt-3 divide-y divide-contour rounded-[var(--radius-panel)] border border-contour bg-white">
              {items.data.map((item) => (
                <li key={item.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{item.description}</p>
                    <p className="truncate text-[13px] text-ink-soft">
                      {[
                        costCategoryLabels[item.category],
                        item.cityId ? cityName.get(item.cityId) : 'Viagem toda',
                        priceSourceLabels[item.priceSource],
                      ].join(', ')}
                    </p>
                  </div>
                  <span className="text-right text-sm tabular-nums">
                    {money(item.amount, item.currency)}
                    {item.unit !== 'TOTAL' ? (
                      <span className="block text-[12px] text-ink-soft">
                        {budgetUnitLabels[item.unit].toLowerCase()}
                      </span>
                    ) : null}
                  </span>
                  <RowMenu
                    label={item.description}
                    onEdit={() => setItemDialog({ item })}
                    onRemove={() =>
                      setRemoving({ kind: 'item', id: item.id, name: item.description })
                    }
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-[var(--radius-control)] border border-dashed border-contour px-4 py-5 text-center text-sm text-ink-soft">
              Nenhum custo previsto. Comece pela hospedagem: valor por noite em cada cidade.
            </p>
          )}
        </section>

        <section aria-labelledby="expenses-title">
          <div className="flex items-center justify-between">
            <h2 id="expenses-title" className="text-xl font-semibold">
              Despesas
            </h2>
            <Button size="sm" onClick={() => setExpenseDialog({ expense: null })}>
              <ReceiptText aria-hidden />
              Lançar despesa
            </Button>
          </div>
          {expenses.data && expenses.data.length > 0 ? (
            <ul className="mt-3 divide-y divide-contour rounded-[var(--radius-panel)] border border-contour bg-white">
              {expenses.data.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-24 shrink-0 text-[13px] text-ink-soft">
                    {formatDate(e.date)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{e.description}</p>
                    <p className="truncate text-[13px] text-ink-soft">
                      {[costCategoryLabels[e.category], e.cityId ? cityName.get(e.cityId) : null]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  <span className="text-right text-sm tabular-nums">
                    {money(e.amount, e.currency)}
                    {e.currency !== cur ? (
                      <span className="block text-[12px] text-ink-soft">
                        {e.amountInTripCurrency
                          ? `${money(e.amountInTripCurrency, cur)}, ${
                              e.conversionSource === 'MANUAL'
                                ? 'valor cobrado'
                                : `cotação de ${e.rateDate ? formatDate(e.rateDate) : 'API'}`
                            }`
                          : 'conversão pendente'}
                      </span>
                    ) : null}
                  </span>
                  <RowMenu
                    label={e.description}
                    onEdit={() => setExpenseDialog({ expense: e })}
                    onRemove={() => setRemoving({ kind: 'expense', id: e.id, name: e.description })}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 rounded-[var(--radius-control)] border border-dashed border-contour px-4 py-5 text-center text-sm text-ink-soft">
              Nenhuma despesa ainda. Lance passagens e reservas já pagas para acompanhar o saldo.
            </p>
          )}
        </section>
      </div>

      <aside className="space-y-6">
        <CurrencyConverter
          defaultFrom={cur}
          defaultTo={
            cur !== 'BRL'
              ? 'BRL'
              : (trip.destinations.flatMap((c) => c.currencies).find((c) => c !== cur) ?? 'USD')
          }
        />

        {sources.length > 0 ? (
          <section className="rounded-[var(--radius-panel)] border border-contour bg-white p-5">
            <h2 className="text-lg font-semibold">De onde vem o estimado</h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              {sources.map(([source, value]) => (
                <li key={source} className="flex justify-between gap-3">
                  <span className="text-ink-soft">{priceSourceLabels[source]}</span>
                  <span className="tabular-nums">{money(value, cur, 0)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-ink-soft">
              Ingressos do roteiro contam por pessoa, vezes {trip.travelers}.
            </p>
          </section>
        ) : null}

        {s.rates.length > 0 ? (
          <section className="rounded-[var(--radius-panel)] bg-paper-deep p-5 text-sm">
            <h2 className="text-lg font-semibold">Cotações usadas</h2>
            <ul className="mt-2 space-y-1">
              {s.rates.map((r) => (
                <li key={r.currency} className="tabular-nums">
                  1 {r.currency} = {r.rate.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}{' '}
                  {cur}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[12px] text-ink-soft">
              {`Fonte ${s.rates[0]!.source}, cotação de ${formatDate(s.rates[0]!.date)}.`}
              {s.rates[0]!.stale
                ? ' O serviço não respondeu; é a última cotação conhecida.'
                : ''}{' '}
              Despesas lançadas mantêm a cotação do dia em que foram registradas.
            </p>
          </section>
        ) : null}
      </aside>

      <BudgetItemDialog
        open={itemDialog !== null}
        onOpenChange={(o) => !o && setItemDialog(null)}
        trip={trip}
        item={itemDialog?.item ?? null}
      />
      <ExpenseDialog
        open={expenseDialog !== null}
        onOpenChange={(o) => !o && setExpenseDialog(null)}
        trip={trip}
        expense={expenseDialog?.expense ?? null}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing?.kind === 'item' ? 'Excluir este custo previsto?' : 'Excluir esta despesa?'}
        description={removing ? `"${removing.name}" sai dos totais.` : ''}
        confirmLabel="Excluir"
        loading={m.removeItem.isPending || m.removeExpense.isPending}
        onConfirm={() => {
          if (!removing) return;
          const done = { onSuccess: () => setRemoving(null) };
          if (removing.kind === 'item') m.removeItem.mutate(removing.id, done);
          else m.removeExpense.mutate(removing.id, done);
        }}
      />
    </div>
  );
}
