import { toast } from 'sonner';
import { ApiRequestError } from './api';

export function toastError(error: unknown, fallback = 'Não foi possível concluir. Tente de novo.') {
  toast.error(error instanceof ApiRequestError ? error.message : fallback);
}
