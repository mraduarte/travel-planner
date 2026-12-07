import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, renderWithProviders } from '@/test/render';
import { TripCard } from './components/trip-card';
import { TripFormDialog } from './components/trip-form-dialog';

afterEach(() => vi.unstubAllGlobals());

const summary = {
  id: 't1',
  name: 'Itália e Suíça',
  description: null,
  coverImageUrl: null,
  startDate: '2027-05-08',
  endDate: '2027-05-22',
  plannedDays: null,
  days: 15,
  travelers: 2,
  budgetAmount: '32000',
  currency: 'BRL',
  travelStyle: null,
  status: 'PLANNING' as const,
  notes: null,
  countries: [
    { code: 'IT', name: 'Itália', flag: '🇮🇹' },
    { code: 'CH', name: 'Suíça', flag: '🇨🇭' },
  ],
  cityCount: 4,
  placeCount: 1,
  createdAt: '2026-12-07T00:00:00Z',
  updatedAt: '2026-12-07T00:00:00Z',
};

describe('TripCard', () => {
  it('resume a viagem com datas, dias, cidades e orçamento', () => {
    renderWithProviders([{ path: '/', element: <TripCard trip={summary} /> }], '/');
    expect(screen.getByRole('link')).toHaveAttribute('href', '/viagens/t1');
    expect(screen.getByText('8 mai a 22 mai 2027')).toBeInTheDocument();
    expect(screen.getByText('15 dias')).toBeInTheDocument();
    expect(screen.getByText('4 cidades')).toBeInTheDocument();
    expect(screen.getByText('1 lugar salvo')).toBeInTheDocument();
    expect(screen.getByText(/Orçamento R\$\s32\.000/)).toBeInTheDocument();
  });
});

describe('TripFormDialog', () => {
  it('cria a viagem só com o nome, enviando datas vazias como null, e abre os destinos', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(201, { ...summary, id: 'nova', destinations: [] }));
    vi.stubGlobal('fetch', fetchMock);
    const { router } = renderWithProviders(
      [
        { path: '/', element: <TripFormDialog open onOpenChange={() => undefined} /> },
        { path: '/viagens/:id/destinos', element: <p>Destinos</p> },
      ],
      '/',
    );
    await userEvent.type(screen.getByLabelText('Nome'), 'Japão 2028');
    await userEvent.click(screen.getByRole('button', { name: 'Criar viagem' }));
    expect(await screen.findByText('Destinos')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/viagens/nova/destinos');
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body).toMatchObject({
      name: 'Japão 2028',
      startDate: null,
      endDate: null,
      currency: 'BRL',
      travelers: 1,
    });
  });

  it('valida a data final antes de enviar', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderWithProviders(
      [{ path: '/', element: <TripFormDialog open onOpenChange={() => undefined} /> }],
      '/',
    );
    await userEvent.type(screen.getByLabelText('Nome'), 'X');
    await userEvent.type(screen.getByLabelText('Início'), '2027-05-10');
    await userEvent.type(screen.getByLabelText('Fim'), '2027-05-01');
    await userEvent.click(screen.getByRole('button', { name: 'Criar viagem' }));
    expect(
      await screen.findByText('A data final precisa ser depois da inicial'),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
