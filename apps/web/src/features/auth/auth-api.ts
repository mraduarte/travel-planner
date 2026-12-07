import type { AuthResponse, LoginInput, RegisterInput, User } from '@travel/contracts';
import { apiRequest } from '@/lib/api';

export const authApi = {
  login: (input: LoginInput) =>
    apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: input, skipAuthRetry: true }),
  register: (input: RegisterInput) =>
    apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: input,
      skipAuthRetry: true,
    }),
  refresh: () => apiRequest<AuthResponse>('/auth/refresh', { method: 'POST', skipAuthRetry: true }),
  logout: () => apiRequest<void>('/auth/logout', { method: 'POST', skipAuthRetry: true }),
  me: () => apiRequest<User>('/auth/me'),
};
