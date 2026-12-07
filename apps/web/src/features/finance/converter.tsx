import { ArrowLeftRight } from 'lucide-react';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { formatDate } from '@/lib/format';
import { money, useRates } from './api';

/** Conversor rápido, com origem e data da cotação sempre à vista. */
export function CurrencyConverter({
  defaultFrom,
  defaultTo,
}: {
  defaultFrom: string;
  defaultTo: string;
}) {
  const [amount, setAmount] = useState('100');
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const rates = useRates(from.toUpperCase());
  const target = to.toUpperCase();
  const rate = rates.data?.rates[target];
  const value = Number(amount.replace(',', '.'));
  const result = rate !== undefined && Number.isFinite(value) ? value * rate : null;

  return (
    <section
      className="rounded-[var(--radius-panel)] border border-contour bg-white p-5"
      aria-labelledby="converter-title"
    >
      <h2 id="converter-title" className="text-lg font-semibold">
        Conversor
      </h2>
      <div className="mt-3 space-y-2">
        <Input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-label="Valor"
        />
        <div className="flex items-center gap-2">
          <Input
            className="min-w-0 flex-1 uppercase"
            maxLength={3}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            aria-label="De"
          />
          <button
            type="button"
            className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-control)] text-ink-soft hover:bg-paper-deep"
            aria-label="Inverter moedas"
            onClick={() => {
              setFrom(to);
              setTo(from);
            }}
          >
            <ArrowLeftRight className="size-4" aria-hidden />
          </button>
          <Input
            className="min-w-0 flex-1 uppercase"
            maxLength={3}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-label="Para"
          />
        </div>
      </div>
      <p className="mt-4 font-display text-[26px] font-semibold leading-none" aria-live="polite">
        {result !== null ? money(result, target) : 'Sem valor'}
      </p>
      <p className="mt-2 text-[13px] text-ink-soft">
        {rates.isPending && from.length === 3
          ? 'Buscando cotação...'
          : rates.isError
            ? 'Cotação indisponível agora para essa moeda.'
            : rates.data && rate === undefined
              ? `Sem cotação de ${from.toUpperCase()} para ${target}.`
              : rates.data
                ? `1 ${rates.data.base} = ${rate?.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} ${target}. Cotação de ${formatDate(rates.data.date)}, fonte ${rates.data.source}${rates.data.stale ? ' (última conhecida; o serviço não respondeu)' : ''}.`
                : null}
      </p>
    </section>
  );
}
