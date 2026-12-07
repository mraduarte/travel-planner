import { zodResolver } from '@hookform/resolvers/zod';
import { type LoginInput, loginSchema } from '@travel/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { ErrorAlert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { applyApiErrors } from './apply-api-errors';
import { useAuth } from './auth-context';
import { AuthLayout } from './auth-layout';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await login(values);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? '/viagens', { replace: true });
    } catch (error) {
      setFormError(applyApiErrors(error, setError, ['email', 'password']));
    }
  });

  return (
    <AuthLayout>
      <h2 className="text-[32px] font-semibold leading-tight">Entrar</h2>
      <p className="mt-1.5 text-ink-soft">Continue de onde parou.</p>
      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
        {formError ? <ErrorAlert>{formError}</ErrorAlert> : null}
        <Field label="E-mail" error={errors.email?.message}>
          <Input type="email" autoComplete="email" autoFocus {...register('email')} />
        </Field>
        <Field label="Senha" error={errors.password?.message}>
          <Input type="password" autoComplete="current-password" {...register('password')} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Entrar
        </Button>
      </form>
      <p className="mt-8 text-sm text-ink-soft">
        Ainda não tem conta?{' '}
        <Link
          to="/criar-conta"
          className="font-semibold text-fjord-600 underline-offset-4 hover:underline"
        >
          Criar conta
        </Link>
      </p>
    </AuthLayout>
  );
}
