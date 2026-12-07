import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@travel/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import type { z } from 'zod';
import { ErrorAlert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { applyApiErrors } from './apply-api-errors';
import { useAuth } from './auth-context';
import { AuthLayout } from './auth-layout';

type RegisterForm = z.input<typeof registerSchema>;

export function RegisterPage() {
  const { register: createAccount } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm, unknown, z.output<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await createAccount(values);
      navigate('/viagens', { replace: true });
    } catch (error) {
      setFormError(applyApiErrors(error, setError, ['name', 'email', 'password']));
    }
  });

  return (
    <AuthLayout>
      <h2 className="text-[32px] font-semibold leading-tight">Criar conta</h2>
      <p className="mt-1.5 text-ink-soft">Leva menos de um minuto.</p>
      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
        {formError ? <ErrorAlert>{formError}</ErrorAlert> : null}
        <Field label="Nome" error={errors.name?.message}>
          <Input autoComplete="name" autoFocus {...register('name')} />
        </Field>
        <Field label="E-mail" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...register('email')} />
        </Field>
        <Field
          label="Senha"
          error={errors.password?.message}
          hint="Mínimo de 8 caracteres, com letras e números."
        >
          <Input type="password" autoComplete="new-password" {...register('password')} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Criar conta
        </Button>
      </form>
      <p className="mt-8 text-sm text-ink-soft">
        Já tem conta?{' '}
        <Link
          to="/entrar"
          className="font-semibold text-fjord-600 underline-offset-4 hover:underline"
        >
          Entrar
        </Link>
      </p>
    </AuthLayout>
  );
}
