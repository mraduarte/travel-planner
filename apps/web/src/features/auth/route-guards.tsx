import { Navigate, Outlet, useLocation } from 'react-router';
import { FullPageLoader } from '@/components/ui/full-page-loader';
import { useAuth } from './auth-context';

export function RequireAuth() {
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === 'loading') return <FullPageLoader />;
  if (state.status === 'anonymous') {
    return <Navigate to="/entrar" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}

export function RedirectIfAuthenticated() {
  const { state } = useAuth();
  if (state.status === 'loading') return <FullPageLoader />;
  if (state.status === 'authenticated') return <Navigate to="/viagens" replace />;
  return <Outlet />;
}
