import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiRequestError } from '@/lib/api';

/** Leva erros de campo da API para o formulário; devolve a mensagem geral, se houver. */
export function applyApiErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): string | null {
  if (!(error instanceof ApiRequestError)) return 'Algo deu errado. Tente de novo.';
  if (error.code === 'EMAIL_IN_USE' && fields.includes('email' as Path<T>)) {
    setError('email' as Path<T>, { message: error.message });
    return null;
  }
  const fieldErrors = error.body.errors?.filter((e) => fields.includes(e.path as Path<T>)) ?? [];
  for (const fieldError of fieldErrors) {
    setError(fieldError.path as Path<T>, { message: fieldError.message });
  }
  return fieldErrors.length > 0 ? null : error.message;
}
