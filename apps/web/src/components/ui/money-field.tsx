import { Field } from './field';
import { Input } from './input';

/** Valor e moeda lado a lado, cada um com seu próprio rótulo acessível. */
export function MoneyField({
  label,
  error,
  hint,
  amount,
  currency,
  onAmount,
  onCurrency,
  currencyLabel = 'Moeda',
}: {
  label: string;
  error?: string;
  hint?: string;
  amount: string;
  currency: string;
  onAmount: (e: { target: { value: string } }) => void;
  onCurrency: (e: { target: { value: string } }) => void;
  currencyLabel?: string;
}) {
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <Field label={label} error={error} hint={hint}>
          <Input inputMode="decimal" value={amount} onChange={onAmount} placeholder="0,00" />
        </Field>
      </div>
      <div className="w-24 shrink-0">
        <Field label={currencyLabel}>
          <Input className="uppercase" maxLength={3} value={currency} onChange={onCurrency} />
        </Field>
      </div>
    </div>
  );
}
