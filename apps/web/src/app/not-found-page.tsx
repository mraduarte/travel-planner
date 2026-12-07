import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="max-w-sm text-center">
        <h1 className="text-[32px] font-semibold">Página não encontrada</h1>
        <p className="mt-2 text-ink-soft">O endereço pode ter mudado ou não existe mais.</p>
        <Button asChild className="mt-6">
          <Link to="/viagens">Ir para suas viagens</Link>
        </Button>
      </div>
    </div>
  );
}
