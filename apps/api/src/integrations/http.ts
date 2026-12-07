export const USER_AGENT = 'TravelPlanner/0.1 (+https://github.com/mraduarte/travel-planner)';

export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    message: string,
    readonly status?: number,
  ) {
    super(`${provider}: ${message}`);
  }
}

/** fetch com timeout, User-Agent próprio (exigido pelas políticas do OSM) e erro padronizado. */
export async function fetchJson<T>(
  provider: string,
  url: string,
  init: RequestInit = {},
  timeoutMs = 8000,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...init.headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new ProviderError(provider, error instanceof Error ? error.message : 'falha de rede');
  }
  if (!response.ok) throw new ProviderError(provider, `HTTP ${response.status}`, response.status);
  try {
    return (await response.json()) as T;
  } catch {
    throw new ProviderError(provider, 'resposta inválida');
  }
}
