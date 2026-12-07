import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './auth-context';
import { LoginPage } from './login-page';

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderLogin() {
  const router = createMemoryRouter(
    [
      { path: '/entrar', element: <LoginPage /> },
      { path: '/viagens', element: <p>Área logada</p> },
    ],
    { initialEntries: ['/entrar'] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

const anonymous = jsonResponse(401, { statusCode: 401, code: 'REFRESH_INVALID', message: 'x' });

describe('LoginPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValueOnce(anonymous);
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('mostra erros de validação sem chamar a API', async () => {
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe um e-mail válido')).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).toHaveBeenCalledTimes(1); // só a tentativa de restaurar a sessão
  });

  it('exibe a mensagem da API quando as credenciais são inválidas', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, {
        statusCode: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'E-mail ou senha incorretos',
      }),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText('E-mail'), 'carlos@exemplo.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'errada123');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos');
  });

  it('entra e navega para as viagens', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        accessToken: 'a',
        expiresIn: 900,
        user: {
          id: '5f8f4d4e-1b2c-4d3e-8f9a-0b1c2d3e4f5a',
          name: 'Carlos',
          email: 'carlos@exemplo.com',
          defaultCurrency: 'BRL',
          locale: 'pt-BR',
          createdAt: '2026-12-07T00:00:00.000Z',
        },
      }),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText('E-mail'), 'carlos@exemplo.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'viagem2027');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Área logada')).toBeInTheDocument();
  });
});
