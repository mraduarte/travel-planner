import type { TripDetail } from '@travel/contracts';
import { ArrowLeft, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useParams } from 'react-router';
import { toast } from 'sonner';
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
import { cn } from '@/lib/cn';
import { formatDateRange, plural } from '@/lib/format';
import { toastError } from '@/lib/toast-error';
import { useDeleteTrip, useTrip } from './api/hooks';
import { TripCover } from './components/trip-cover';
import { TripFormDialog } from './components/trip-form-dialog';
import { TripStatusBadge } from './components/trip-status';

const tabs = [
  { to: '', label: 'Visão geral', end: true },
  { to: 'destinos', label: 'Destinos' },
  { to: 'roteiro', label: 'Roteiro' },
  { to: 'transportes', label: 'Transportes' },
  { to: 'lugares', label: 'Lugares' },
  { to: 'mapa', label: 'Mapa' },
  { to: 'orcamento', label: 'Orçamento' },
  { to: 'cofrinho', label: 'Cofrinho' },
];

export function useTripContext() {
  return useOutletContext<{ trip: TripDetail }>();
}

export function TripLayout() {
  const { tripId = '' } = useParams();
  const navigate = useNavigate();
  const trip = useTrip(tripId);
  const deleteTrip = useDeleteTrip();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (trip.isPending) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <Skeleton className="h-40 rounded-[var(--radius-panel)]" />
        <Skeleton className="h-10 w-72" />
      </div>
    );
  }
  if (trip.isError) {
    return (
      <div className="mx-auto max-w-6xl">
        <QueryError error={trip.error} onRetry={() => trip.refetch()} />
      </div>
    );
  }

  const data = trip.data;
  const dates = formatDateRange(data.startDate, data.endDate);

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        to="/viagens"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Viagens
      </Link>

      <header className="relative mt-3 overflow-hidden rounded-[var(--radius-panel)]">
        <div className="h-36 sm:h-44">
          <TripCover seed={data.id} imageUrl={data.coverImageUrl} variant="banner" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5">
          <div className="min-w-0 text-paper">
            <div className="mb-2">
              <TripStatusBadge status={data.status} />
            </div>
            <h1 className="truncate text-[30px] font-semibold leading-tight text-paper sm:text-[36px]">
              {data.name}
            </h1>
            <p className="mt-1 text-sm text-paper/85">
              {[dates ?? 'Sem datas definidas', data.days ? plural(data.days, 'dia', 'dias') : null]
                .filter(Boolean)
                .join(', ')}
            </p>
          </div>
        </div>
        <div className="absolute right-4 top-4 flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
            <Pencil aria-hidden />
            Editar
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="icon" className="size-8" aria-label="Mais ações">
                <MoreHorizontal aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="text-danger" onSelect={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden />
                Excluir viagem
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <nav aria-label="Seções da viagem" className="mt-5 border-b border-contour">
        <ul className="-mb-px flex gap-1 overflow-x-auto">
          {tabs.map((tab) => (
            <li key={tab.label}>
              <NavLink
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  cn(
                    'block whitespace-nowrap border-b-2 px-3 py-2.5 text-[15px] font-medium transition-colors',
                    isActive
                      ? 'border-fjord text-fjord'
                      : 'border-transparent text-ink-soft hover:text-ink',
                  )
                }
              >
                {tab.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="py-6">
        <Outlet context={{ trip: data }} />
      </div>

      <TripFormDialog open={editing} onOpenChange={setEditing} trip={data} />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Excluir esta viagem?"
        description={`"${data.name}" e todos os destinos e lugares salvos nela serão apagados. Não dá para desfazer.`}
        confirmLabel="Excluir viagem"
        loading={deleteTrip.isPending}
        onConfirm={() =>
          deleteTrip.mutate(data.id, {
            onSuccess: () => {
              toast.success('Viagem excluída.');
              navigate('/viagens', { replace: true });
            },
            onError: (e) => toastError(e),
          })
        }
      />
    </div>
  );
}
