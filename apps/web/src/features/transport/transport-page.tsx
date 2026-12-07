import {
  formatMinutes,
  optionTotal,
  priceSourceLabels,
  type TransportLeg,
  type TransportMode,
  transportModeLabels,
  type TransportOption,
} from '@travel/contracts';
import {
  AlertTriangle,
  Bus,
  Car,
  CircleCheck,
  CircleDashed,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plane,
  Plus,
  Route,
  Ship,
  TrainFront,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { QueryError } from '@/components/ui/query-error';
import { Skeleton } from '@/components/ui/skeleton';
import { formatPrice } from '@/features/itinerary/activity-card';
import { useTripContext } from '@/features/trips/trip-layout';
import { cn } from '@/lib/cn';
import { formatDate, plural } from '@/lib/format';
import { searchLinks, useTransport, useTransportMutations } from './api';
import { CustomLegDialog, OptionDialog } from './dialogs';

export const modeIcons: Record<TransportMode, typeof TrainFront> = {
  TRAIN: TrainFront,
  BUS: Bus,
  FLIGHT: Plane,
  CAR: Car,
  FERRY: Ship,
  OTHER: Route,
};

const kindLabel = { START: 'Ida', END: 'Volta', AUTO: null } as const;

export function TransportPage() {
  const { trip } = useTripContext();
  const legs = useTransport(trip.id);
  const m = useTransportMutations(trip.id);
  const [optionDialog, setOptionDialog] = useState<{
    leg: TransportLeg;
    option: TransportOption | null;
  } | null>(null);
  const [customLeg, setCustomLeg] = useState<'START' | 'END' | null>(null);
  const [removing, setRemoving] = useState<
    | { kind: 'leg'; leg: TransportLeg }
    | { kind: 'option'; leg: TransportLeg; option: TransportOption }
    | null
  >(null);

  if (legs.isError) return <QueryError error={legs.error} onRetry={() => legs.refetch()} />;
  if (legs.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  const list = legs.data;
  const hasStart = list.some((l) => l.kind === 'START');
  const hasEnd = list.some((l) => l.kind === 'END');
  const withoutChoice = list.filter((l) => !l.selectedOptionId).length;
  const paidCount = list.filter((l) => l.options.some((o) => o.paid)).length;

  const togglePaid = (leg: TransportLeg, option: TransportOption) =>
    option.paid
      ? m.unpay.mutate(
          { legId: leg.id, optionId: option.id },
          { onSuccess: () => toast.success('Pagamento desfeito. A despesa saiu do orçamento.') },
        )
      : m.pay.mutate(
          { legId: leg.id, optionId: option.id },
          {
            onSuccess: () =>
              toast.success('Marcado como pago. A despesa foi lançada no Orçamento.'),
          },
        );

  return (
    <div className="max-w-4xl">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <p className="text-ink-soft">
          {list.length === 0
            ? 'Os trechos aparecem quando a viagem tiver duas cidades ou mais.'
            : [
                plural(list.length, 'trecho', 'trechos'),
                withoutChoice > 0
                  ? `${withoutChoice} sem opção escolhida`
                  : 'todos com opção escolhida',
                `${paidCount} pago${paidCount === 1 ? '' : 's'}`,
              ].join(', ') + '.'}
        </p>
        <span className="ml-auto flex gap-2">
          {!hasStart ? (
            <Button variant="secondary" size="sm" onClick={() => setCustomLeg('START')}>
              <Plus aria-hidden />
              Ida
            </Button>
          ) : null}
          {!hasEnd ? (
            <Button variant="secondary" size="sm" onClick={() => setCustomLeg('END')}>
              <Plus aria-hidden />
              Volta
            </Button>
          ) : null}
        </span>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={Route}
          title="Nenhum trecho ainda"
          action={
            <Button asChild>
              <Link to="../destinos">Adicionar cidades</Link>
            </Button>
          }
        >
          Cada par de cidades vizinhas no roteiro vira um trecho. Você também pode adicionar a ida e
          a volta.
        </EmptyState>
      ) : (
        <ol className="space-y-4">
          {list.map((leg) => (
            <LegCard
              key={leg.id}
              leg={leg}
              travelers={trip.travelers}
              onAddOption={() => setOptionDialog({ leg, option: null })}
              onEditOption={(option) => setOptionDialog({ leg, option })}
              onRemoveOption={(option) => setRemoving({ kind: 'option', leg, option })}
              onSelect={(option) =>
                m.updateLeg.mutate({ legId: leg.id, selectedOptionId: option.id })
              }
              onTogglePaid={(option) => togglePaid(leg, option)}
              onRemoveLeg={() => setRemoving({ kind: 'leg', leg })}
              busy={m.pay.isPending || m.unpay.isPending || m.updateLeg.isPending}
            />
          ))}
        </ol>
      )}

      <OptionDialog
        open={optionDialog !== null}
        onOpenChange={(o) => !o && setOptionDialog(null)}
        trip={trip}
        leg={optionDialog?.leg ?? null}
        option={optionDialog?.option ?? null}
      />
      <CustomLegDialog
        open={customLeg !== null}
        onOpenChange={(o) => !o && setCustomLeg(null)}
        trip={trip}
        kind={customLeg ?? 'START'}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing?.kind === 'leg' ? 'Excluir este trecho?' : 'Excluir esta opção?'}
        description={
          removing?.kind === 'leg'
            ? `${removing.leg.fromName} para ${removing.leg.toName} e as opções salvas nele serão apagados. Despesas já lançadas continuam no orçamento.`
            : removing
              ? 'A opção sai do trecho. Se já foi paga, a despesa continua no orçamento.'
              : ''
        }
        confirmLabel="Excluir"
        loading={m.removeLeg.isPending || m.removeOption.isPending}
        onConfirm={() => {
          if (!removing) return;
          const done = { onSuccess: () => setRemoving(null) };
          if (removing.kind === 'leg') m.removeLeg.mutate(removing.leg.id, done);
          else
            m.removeOption.mutate({ legId: removing.leg.id, optionId: removing.option.id }, done);
        }}
      />
    </div>
  );
}

function LegCard({
  leg,
  travelers,
  onAddOption,
  onEditOption,
  onRemoveOption,
  onSelect,
  onTogglePaid,
  onRemoveLeg,
  busy,
}: {
  leg: TransportLeg;
  travelers: number;
  onAddOption: () => void;
  onEditOption: (o: TransportOption) => void;
  onRemoveOption: (o: TransportOption) => void;
  onSelect: (o: TransportOption) => void;
  onTogglePaid: (o: TransportOption) => void;
  onRemoveLeg: () => void;
  busy: boolean;
}) {
  const selected = leg.options.find((o) => o.id === leg.selectedOptionId);
  const Icon = selected ? modeIcons[selected.mode] : Route;
  const removable = leg.kind !== 'AUTO' || leg.orphaned !== null;
  const paidElsewhere = leg.options.find((o) => o.paid && o.id !== leg.selectedOptionId);
  return (
    <li
      className={cn(
        'rounded-[var(--radius-panel)] border bg-white',
        leg.orphaned ? 'border-trail' : 'border-contour',
      )}
    >
      <header className="flex flex-wrap items-start gap-3 border-b border-contour px-5 py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-fjord-100 text-fjord">
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {leg.fromName} para {leg.toName}
            {kindLabel[leg.kind] ? <Badge>{kindLabel[leg.kind]}</Badge> : null}
          </h2>
          <p className="text-sm text-ink-soft">
            {[
              leg.date ? formatDate(leg.date) : 'Data a definir',
              leg.distanceKm !== null ? `cerca de ${leg.distanceKm} km em linha reta` : null,
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
        </div>
        <span className="flex gap-1">
          <Button variant="secondary" size="sm" onClick={onAddOption}>
            <Plus aria-hidden />
            Opção
          </Button>
          {removable ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="Excluir trecho"
              onClick={onRemoveLeg}
            >
              <Trash2 aria-hidden />
            </Button>
          ) : null}
        </span>
        {paidElsewhere ? (
          <p
            className="flex w-full gap-2 rounded-[var(--radius-control)] bg-trail/15 px-3 py-2 text-sm text-trail-700"
            role="status"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {`Você pagou ${paidElsewhere.company ?? transportModeLabels[paidElsewhere.mode]}, mas a opção escolhida é outra. O orçamento conta a escolhida como prevista e o pagamento como gasto.`}
          </p>
        ) : null}
        {leg.orphaned ? (
          <p
            className="flex w-full gap-2 rounded-[var(--radius-control)] bg-trail/15 px-3 py-2 text-sm text-trail-700"
            role="status"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {leg.orphaned === 'PAID'
              ? 'Este trecho saiu da ordem das cidades, mas tem uma reserva paga. Confira se ainda vale ou cancele a reserva antes de excluir.'
              : 'Este trecho saiu da ordem das cidades. Guardamos as opções que você salvou; exclua se não precisar mais.'}
          </p>
        ) : null}
      </header>

      {leg.options.length === 0 ? (
        <p className="px-5 py-4 text-sm text-ink-soft">
          Nenhuma opção ainda. Pesquise nos links abaixo e salve o que encontrar.
        </p>
      ) : (
        <ul
          className="divide-y divide-contour"
          aria-label={`Opções de ${leg.fromName} para ${leg.toName}`}
        >
          {leg.options.map((option) => (
            <OptionRow
              key={option.id}
              legId={leg.id}
              option={option}
              selected={option.id === leg.selectedOptionId}
              travelers={travelers}
              onSelect={() => onSelect(option)}
              onTogglePaid={() => onTogglePaid(option)}
              onEdit={() => onEditOption(option)}
              onRemove={() => onRemoveOption(option)}
              busy={busy}
            />
          ))}
        </ul>
      )}

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-contour px-5 py-3 text-sm">
        <span className="text-ink-soft">Pesquisar em</span>
        {searchLinks(leg).map((link) => (
          <a
            key={link.label}
            href={link.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-fjord underline-offset-4 hover:underline"
            title={link.hint}
          >
            {link.label}
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        ))}
      </footer>
    </li>
  );
}

function OptionRow({
  legId,
  option,
  selected,
  travelers,
  onSelect,
  onTogglePaid,
  onEdit,
  onRemove,
  busy,
}: {
  legId: string;
  option: TransportOption;
  selected: boolean;
  travelers: number;
  onSelect: () => void;
  onTogglePaid: () => void;
  onEdit: () => void;
  onRemove: () => void;
  busy: boolean;
}) {
  const Icon = modeIcons[option.mode];
  const total = optionTotal(option, travelers);
  const times =
    option.departureTime && option.arrivalTime
      ? `${option.departureTime}–${option.arrivalTime}`
      : (option.departureTime ?? null);
  const title = [transportModeLabels[option.mode], option.company].filter(Boolean).join(', ');
  return (
    <li
      className={cn('flex flex-wrap items-center gap-3 px-5 py-3', selected && 'bg-fjord-100/40')}
    >
      <input
        type="radio"
        name={`leg-${legId}`}
        className="size-4 accent-fjord"
        checked={selected}
        onChange={onSelect}
        disabled={busy}
        aria-label={`Escolher ${title}`}
      />
      <Icon className="size-4 shrink-0 text-ink-soft" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {title}
          {option.bookingUrl ? (
            <a
              href={option.bookingUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-2 inline-flex items-center gap-1 text-[13px] font-semibold text-fjord hover:underline"
            >
              comprar
              <ExternalLink className="size-3" aria-hidden />
            </a>
          ) : null}
        </p>
        <p className="truncate text-[13px] text-ink-soft">
          {[
            times,
            option.durationMinutes ? formatMinutes(option.durationMinutes) : null,
            option.price ? priceSourceLabels[option.priceSource] : 'Sem preço',
            option.notes,
          ]
            .filter(Boolean)
            .join(', ')}
        </p>
      </div>
      {option.price ? (
        <span className="text-right text-sm tabular-nums">
          {formatPrice(option.price, option.currency)}
          <span className="block text-[12px] text-ink-soft">
            {option.priceUnit === 'PER_PERSON'
              ? `por pessoa${travelers > 1 && total !== null ? `, ${formatPrice(total.toFixed(2), option.currency)} no total` : ''}`
              : 'total do grupo'}
          </span>
        </span>
      ) : null}
      {option.price ? (
        <button
          type="button"
          onClick={onTogglePaid}
          disabled={busy}
          aria-pressed={option.paid}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] font-semibold transition-colors disabled:opacity-60',
            option.paid
              ? 'border-fjord bg-fjord text-paper hover:bg-fjord-600'
              : 'border-trail bg-white text-trail-700 hover:bg-trail/15',
          )}
        >
          {option.paid ? (
            <CircleCheck className="size-3.5" aria-hidden />
          ) : (
            <CircleDashed className="size-3.5" aria-hidden />
          )}
          {option.paid ? 'Pago' : 'A pagar'}
        </button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8" aria-label={`Ações de ${title}`}>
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
    </li>
  );
}
