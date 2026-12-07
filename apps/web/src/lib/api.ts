import type { ApiError } from '@travel/contracts';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiError,
  ) {
    super(body.message);
  }

  get code() {
    return this.body.code;
  }
}

type TokenProvider = {
  getAccessToken: () => string | null;
  /** Tenta renovar a sessão; devolve o novo token ou null. */
  refresh: () => Promise<string | null>;
};

let tokenProvider: TokenProvider | null = null;

export function configureApiAuth(provider: TokenProvider | null) {
  tokenProvider = provider;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** Não tenta renovar a sessão em caso de 401 (usado pelas rotas de auth). */
  skipAuthRetry?: boolean;
}

async function parseError(response: Response): Promise<ApiRequestError> {
  let body: ApiError;
  try {
    body = (await response.json()) as ApiError;
  } catch {
    body = {
      statusCode: response.status,
      code: 'INTERNAL',
      message: 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.',
    };
  }
  return new ApiRequestError(response.status, body);
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, skipAuthRetry, headers, ...init } = options;

  const send = (token: string | null) =>
    fetch(`/api${path}`, {
      ...init,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

  let response: Response;
  try {
    response = await send(tokenProvider?.getAccessToken() ?? null);
    if (response.status === 401 && !skipAuthRetry && tokenProvider) {
      const renewed = await tokenProvider.refresh();
      if (renewed) response = await send(renewed);
    }
  } catch {
    throw new ApiRequestError(0, {
      statusCode: 0,
      code: 'INTERNAL',
      message: 'Sem conexão com o servidor. Verifique sua internet e tente de novo.',
    });
  }

  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
