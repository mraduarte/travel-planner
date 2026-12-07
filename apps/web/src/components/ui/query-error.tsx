import { RotateCw } from 'lucide-react';
import { ApiRequestError } from '@/lib/api';
import { ErrorAlert } from './alert';
import { Button } from './button';

export function QueryError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message =
    error instanceof ApiRequestError ? error.message : 'Não foi possível carregar os dados.';
  return (
    <div className="space-y-3">
      <ErrorAlert>{message}</ErrorAlert>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCw aria-hidden />
          Tentar de novo
        </Button>
      ) : null}
    </div>
  );
}
