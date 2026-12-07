import type { AuthResponse, LoginInput, RegisterInput, User } from '@travel/contracts';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ApiRequestError, configureApiAuth } from '@/lib/api';
import { authApi } from './auth-api';

type AuthState =
  | { status: 'loading'; user: null }
  | { status: 'anonymous'; user: null }
  | { status: 'authenticated'; user: User };

interface AuthContextValue {
  state: AuthState;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Se outra aba renovou a sessão no mesmo instante, o cookie já é o novo: tenta mais uma vez. */
async function refreshWithRaceRetry(): Promise<AuthResponse> {
  try {
    return await authApi.refresh();
  } catch (error) {
    if (error instanceof ApiRequestError && error.code === 'REFRESH_CONFLICT') {
      await new Promise((resolve) => setTimeout(resolve, 300));
      return authApi.refresh();
    }
    throw error;
  }
}

/**
 * O access token vive só em memória. A sessão é restaurada pelo cookie
 * httpOnly de refresh, que o JavaScript não consegue ler.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });
  const accessToken = useRef<string | null>(null);
  const refreshInFlight = useRef<Promise<string | null> | null>(null);

  const applySession = useCallback((session: AuthResponse) => {
    accessToken.current = session.accessToken;
    setState({ status: 'authenticated', user: session.user });
  }, []);

  const clearSession = useCallback(() => {
    accessToken.current = null;
    setState({ status: 'anonymous', user: null });
    queryClient.clear();
  }, [queryClient]);

  /** Uma única renovação por vez, mesmo com várias requisições recebendo 401 juntas. */
  const refresh = useCallback(() => {
    refreshInFlight.current ??= refreshWithRaceRetry()
      .then((session) => {
        applySession(session);
        return session.accessToken;
      })
      .catch(() => {
        clearSession();
        return null;
      })
      .finally(() => {
        refreshInFlight.current = null;
      });
    return refreshInFlight.current;
  }, [applySession, clearSession]);

  useEffect(() => {
    configureApiAuth({ getAccessToken: () => accessToken.current, refresh });
    void refresh();
    return () => configureApiAuth(null);
  }, [refresh]);

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      login: async (input) => applySession(await authApi.login(input)),
      register: async (input) => applySession(await authApi.register(input)),
      logout: async () => {
        try {
          await authApi.logout();
        } finally {
          clearSession();
        }
      },
    }),
    [state, applySession, clearSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return context;
}
