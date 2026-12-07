import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { Button } from '@/components/ui/button';

/** Tela de erro inesperado: explica o que fazer em vez de mostrar a pilha de erro. */
export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  if (import.meta.env.DEV) console.error(error);
  return (
    <div className="grid min-h-[60dvh] place-items-center px-6">
      <div className="max-w-sm text-center">
        <h1 className="text-[28px] font-semibold">
          {notFound ? 'Página não encontrada' : 'Algo deu errado nesta tela'}
        </h1>
        <p className="mt-2 text-ink-soft">
          {notFound
            ? 'O endereço pode ter mudado.'
            : 'Recarregue a página. Se continuar, volte para suas viagens e tente de novo.'}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Recarregar
          </Button>
          <Button asChild>
            <Link to="/viagens">Suas viagens</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
