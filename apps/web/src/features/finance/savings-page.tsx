import { PiggyBank, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { QueryError } from '@/components/ui/query-error';
import { Skeleton } from '@/components/ui/skeleton';
import { useTripContext } from '@/features/trips/trip-layout';
import { ApiRequestError } from '@/lib/api';
import { formatDate, plural } from '@/lib/format';
import { money, useSavings, useSavingsMutations } from './api';

const monthFormat = new Intl.DateTimeFormat('pt-BR', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const monthLong = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const monthLabel = (m: string, long = false) =>
  (long ? monthLong : monthFormat)
    .format(new Date(`${m}-01T00:00:00Z`))
    .replace('.', '')
    .replace(' de ', ' ');
const thisMonth = () => new Date().toISOString().slice(0, 7);

const SAVED = '#1d5a57';

function errorMessage(error: unknown) {
  if (error instanceof ApiRequestError) return error.body.errors?.[0]?.message ?? error.message;
  return 'Não foi possível salvar.';
}

export function SavingsPage() {
  const { trip } = useTripContext();
  const savings = useSavings(trip.id);
  const m = useSavingsMutations(trip.id);
  const [month, setMonth] = useState(thisMonth());
  const [balance, setBalance] = useState('');
  const [goal, setGoal] = useState({ targetAmount: '', currency: 'BRL', targetDate: '' });

  useEffect(() => {
    if (!savings.data) return;
    const g = savings.data.goal;
    setGoal({
      targetAmount: g.targetAmount ?? '',
      currency: g.currency,
      targetDate: g.targetDate ?? '',
    });
  }, [savings.data]);

  useEffect(() => {
    const entry = savings.data?.entries.find((e) => e.month === month);
    setBalance(entry?.balance ?? '');
  }, [month, savings.data]);

  if (savings.isError)
    return <QueryError error={savings.error} onRetry={() => savings.refetch()} />;
  if (savings.isPending) return <Skeleton className="h-72" />;

  const { summary: s, entries } = savings.data;
  const cur = savings.data.goal.currency;
  const pct = s.progress !== null ? Math.round(s.progress * 100) : null;
  const maxBalance = Math.max(1, s.target ?? 0, ...entries.map((e) => Number(e.balance)));

  const saveEntry = () =>
    m.setEntry.mutate(
      { month, balance },
      {
        onSuccess: () => toast.success(`Cofrinho de ${monthLabel(month, true)} atualizado.`),
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  const saveGoal = () =>
    m.updateGoal.mutate(
      {
        targetAmount: goal.targetAmount,
        currency: goal.currency.toUpperCase(),
        targetDate: goal.targetDate,
      },
      {
        onSuccess: () => toast.success('Meta salva.'),
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  const targetNote =
    s.targetSource === 'MANUAL'
      ? 'Meta definida por você'
      : s.targetSource === 'BUDGET'
        ? 'Meta = orçamento da viagem'
        : s.targetSource === 'ESTIMATE'
          ? 'Meta = estimativa do roteiro e custos previstos'
          : 'Sem meta: defina um valor, um orçamento ou custos previstos';

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-8">
        <section
          className="rounded-[var(--radius-panel)] bg-fjord p-6 text-paper sm:p-8"
          aria-labelledby="piggy-title"
        >
          <h2 id="piggy-title" className="flex items-center gap-2 text-lg font-semibold text-paper">
            <PiggyBank className="size-5 text-trail" aria-hidden />
            Guardado para {trip.name}
          </h2>
          <p className="mt-4 font-display text-[44px] font-semibold leading-none text-paper sm:text-[56px]">
            {money(s.saved, cur, 0)}
          </p>
          <p className="mt-2 text-paper/80">
            {s.target !== null ? `de ${money(s.target, cur, 0)}` : 'Sem meta definida'}
            {pct !== null ? `, ${pct}%` : ''}
          </p>
          {s.target !== null ? (
            <div
              className="mt-5 h-3 overflow-hidden rounded-full bg-paper/15"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct ?? 0}
              aria-label="Progresso do cofrinho"
            >
              <div className="h-full rounded-full bg-trail" style={{ width: `${pct ?? 0}%` }} />
            </div>
          ) : null}
          <p className="mt-5 text-[15px] leading-relaxed text-paper/90">
            {s.remaining === 0 && s.target !== null
              ? 'Meta alcançada. Boa viagem!'
              : s.remaining !== null && s.monthlyNeeded !== null && s.targetMonth
                ? `Faltam ${money(s.remaining, cur, 0)}. Guardando ${money(s.monthlyNeeded, cur, 0)} por mês, você chega lá em ${monthLabel(s.targetMonth, true)} (${plural(Math.max(1, s.monthsLeft ?? 0), 'mês', 'meses')}).`
                : s.remaining !== null
                  ? `Faltam ${money(s.remaining, cur, 0)}. Defina a data da viagem para ver quanto guardar por mês.`
                  : null}
          </p>
          <p className="mt-3 text-[12px] text-paper/70">
            {targetNote}
            {s.targetRate
              ? `, convertida a ${s.targetRate.rate.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} (${s.targetRate.source}, ${formatDate(s.targetRate.date)})`
              : ''}
            .
          </p>
        </section>

        <section aria-labelledby="history-title">
          <h2 id="history-title" className="text-xl font-semibold">
            Mês a mês
          </h2>
          {entries.length === 0 ? (
            <p className="mt-3 rounded-[var(--radius-control)] border border-dashed border-contour px-4 py-5 text-center text-sm text-ink-soft">
              Ainda sem registros. Informe ao lado quanto você já tem guardado.
            </p>
          ) : (
            <>
              <div className="mt-4 flex h-44 items-end gap-2 border-b border-contour" aria-hidden>
                {entries.map((e) => {
                  const h = (Number(e.balance) / maxBalance) * 100;
                  return (
                    <div
                      key={e.month}
                      className="flex h-full min-w-0 flex-1 flex-col justify-end"
                      title={`${monthLabel(e.month)}: ${money(e.balance, cur)}`}
                    >
                      <div
                        className="rounded-t-[4px]"
                        style={{ height: `${Math.max(1, h)}%`, background: SAVED }}
                      />
                    </div>
                  );
                })}
              </div>
              <div
                className="mt-1.5 flex gap-2 text-center text-[12px] capitalize text-ink-soft"
                aria-hidden
              >
                {entries.map((e) => (
                  <span key={e.month} className="min-w-0 flex-1 truncate">
                    {monthLabel(e.month)}
                  </span>
                ))}
              </div>
              <ul className="mt-3 divide-y divide-contour rounded-[var(--radius-panel)] border border-contour bg-white">
                {[...entries].reverse().map((e, i, list) => {
                  const previous = list[i + 1];
                  const delta = previous ? Number(e.balance) - Number(previous.balance) : null;
                  return (
                    <li key={e.month} className="flex items-center gap-3 px-4 py-2.5">
                      <button
                        type="button"
                        className="w-28 shrink-0 text-left text-sm font-medium capitalize hover:text-fjord"
                        onClick={() => setMonth(e.month)}
                      >
                        {monthLabel(e.month)}
                      </button>
                      <span className="flex-1 text-[13px] text-ink-soft">
                        {delta !== null
                          ? `${delta >= 0 ? '+' : '-'}${money(Math.abs(delta), cur, 0)} no mês`
                          : 'Primeiro registro'}
                        {e.note ? `. ${e.note}` : ''}
                      </span>
                      <span className="tabular-nums">{money(e.balance, cur)}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={`Apagar ${monthLabel(e.month)}`}
                        onClick={() => m.removeEntry.mutate(e.month)}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </div>

      <aside className="space-y-6">
        <section className="rounded-[var(--radius-panel)] border border-contour bg-white p-5">
          <h2 className="text-lg font-semibold">Atualizar o cofrinho</h2>
          <p className="mt-1 text-[13px] text-ink-soft">
            {s.updatedThisMonth
              ? 'Este mês já foi registrado. Pode corrigir quando quiser.'
              : 'Informe o total guardado até agora, não só o depósito do mês.'}
          </p>
          <div className="mt-4 space-y-4">
            <Field label="Mês">
              <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            </Field>
            <Field label={`Total guardado (${cur})`}>
              <Input
                inputMode="decimal"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                placeholder="0,00"
              />
            </Field>
            <Button
              className="w-full"
              onClick={saveEntry}
              loading={m.setEntry.isPending}
              disabled={!balance.trim() || !month}
            >
              Salvar {month ? monthLabel(month) : ''}
            </Button>
          </div>
        </section>

        <section className="rounded-[var(--radius-panel)] border border-contour bg-white p-5">
          <h2 className="text-lg font-semibold">Meta</h2>
          <div className="mt-4 space-y-4">
            <Field
              label="Valor da meta"
              hint="Vazio: usa o orçamento da viagem ou, sem ele, o estimado."
            >
              <Input
                inputMode="decimal"
                value={goal.targetAmount}
                onChange={(e) => setGoal((g) => ({ ...g, targetAmount: e.target.value }))}
                placeholder="Automática"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Moeda">
                <Input
                  className="uppercase"
                  maxLength={3}
                  value={goal.currency}
                  onChange={(e) => setGoal((g) => ({ ...g, currency: e.target.value }))}
                />
              </Field>
              <Field label="Juntar até">
                <Input
                  type="date"
                  value={goal.targetDate}
                  onChange={(e) => setGoal((g) => ({ ...g, targetDate: e.target.value }))}
                />
              </Field>
            </div>
            <p className="text-[12px] text-ink-soft">Sem data, vale o início da viagem.</p>
            <Button
              variant="secondary"
              className="w-full"
              onClick={saveGoal}
              loading={m.updateGoal.isPending}
            >
              Salvar meta
            </Button>
          </div>
        </section>
      </aside>
    </div>
  );
}
