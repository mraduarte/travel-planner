import { createBrowserRouter, Navigate } from 'react-router';
import { AppLayout } from '@/components/layout/app-layout';
import { LoginPage } from '@/features/auth/login-page';
import { RegisterPage } from '@/features/auth/register-page';
import { RedirectIfAuthenticated, RequireAuth } from '@/features/auth/route-guards';
import { TripsPage } from '@/features/trips/trips-page';
import { NotFoundPage } from './not-found-page';
import { RouteError } from './route-error';

export const routes = [
  {
    element: <RedirectIfAuthenticated />,
    children: [
      { path: '/entrar', element: <LoginPage /> },
      { path: '/criar-conta', element: <RegisterPage /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        errorElement: <RouteError />,
        children: [
          { path: '/', element: <Navigate to="/viagens" replace /> },
          { path: '/viagens', element: <TripsPage /> },
          {
            // Telas da viagem carregam sob demanda para manter o primeiro carregamento leve.
            path: '/viagens/:tripId',
            lazy: async () => ({
              Component: (await import('@/features/trips/trip-layout')).TripLayout,
            }),
            children: [
              {
                index: true,
                lazy: async () => ({
                  Component: (await import('@/features/trips/pages/overview-page')).OverviewPage,
                }),
              },
              {
                path: 'destinos',
                lazy: async () => ({
                  Component: (await import('@/features/destinations/destinations-page'))
                    .DestinationsPage,
                }),
              },
              {
                path: 'roteiro',
                lazy: async () => ({
                  Component: (await import('@/features/itinerary/itinerary-page')).ItineraryPage,
                }),
              },
              {
                path: 'orcamento',
                lazy: async () => ({
                  Component: (await import('@/features/finance/budget-page')).BudgetPage,
                }),
              },
              {
                path: 'cofrinho',
                lazy: async () => ({
                  Component: (await import('@/features/finance/savings-page')).SavingsPage,
                }),
              },
              {
                path: 'mapa',
                lazy: async () => ({
                  Component: (await import('@/features/map/map-page')).MapPage,
                }),
              },
              {
                path: 'transportes',
                lazy: async () => ({
                  Component: (await import('@/features/transport/transport-page')).TransportPage,
                }),
              },
              {
                path: 'lugares',
                lazy: async () => ({
                  Component: (await import('@/features/places/places-page')).PlacesPage,
                }),
              },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];

export const router = createBrowserRouter(routes);
