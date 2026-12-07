import { Plus } from 'lucide-react';
import { RouteMap } from '@/components/brand/route-map';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';

export function TripsPage() {
  const { state } = useAuth();
  const firstName = state.status === 'authenticated' ? state.user.name.split(' ')[0] : '';

  return (
    <div className="mx-auto max-w-5xl">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-ink-soft">Olá, {firstName}</p>
          <h1 className="mt-1 text-[34px] font-semibold leading-tight">Suas viagens</h1>
        </div>
      </header>

      <section
        aria-labelledby="empty-title"
        className="mt-10 grid items-center gap-8 overflow-hidden rounded-[var(--radius-panel)] bg-paper-deep px-6 py-10 sm:px-10 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]"
      >
        <div className="max-w-md">
          <h2 id="empty-title" className="text-[26px] font-semibold leading-tight">
            Nenhuma viagem por aqui ainda
          </h2>
          <p className="mt-3 leading-relaxed text-ink-soft">
            Comece só com um nome. Datas, cidades e orçamento podem entrar depois, conforme você
            decide.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button size="lg" disabled aria-describedby="create-trip-note">
              <Plus aria-hidden />
              Criar viagem
            </Button>
            <span id="create-trip-note" className="text-sm text-ink-soft">
              Disponível na próxima atualização
            </span>
          </div>
        </div>
        <RouteMap tone="light" className="mx-auto max-w-[240px] md:max-w-sm" />
      </section>
    </div>
  );
}
