import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, apiRequest, configureApiAuth } from './api';

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  configureApiAuth(null);
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('envia o access token e renova a sessão uma vez ao receber 401', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'x' }),
      )
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const refresh = vi.fn().mockResolvedValue('novo-token');
    configureApiAuth({ getAccessToken: () => 'velho-token', refresh });

    await expect(apiRequest('/auth/me')).resolves.toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]![1].headers.Authorization).toBe('Bearer velho-token');
    expect(fetchMock.mock.calls[1]![1].headers.Authorization).toBe('Bearer novo-token');
  });

  it('não tenta renovar nas rotas de autenticação', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(401, {
          statusCode: 401,
          code: 'INVALID_CREDENTIALS',
          message: 'E-mail ou senha incorretos',
        }),
      ),
    );
    const refresh = vi.fn();
    configureApiAuth({ getAccessToken: () => null, refresh });

    const error = await apiRequest<never>('/auth/login', {
      method: 'POST',
      skipAuthRetry: true,
    }).catch((e: unknown) => e as ApiRequestError);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error.code).toBe('INVALID_CREDENTIALS');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('traduz falha de rede para mensagem acionável', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const error = await apiRequest<never>('/health').catch((e: unknown) => e as ApiRequestError);
    expect(error.message).toMatch(/Sem conexão/);
  });
});
