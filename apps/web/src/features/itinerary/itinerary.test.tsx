import type { Activity, TripDetail } from '@travel/contracts';
import { buildItineraryDays } from '@travel/contracts';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { BoardView } from './board-view';
import { CalendarView } from './calendar-view';

const trip = {
  id: 't1',
  startDate: '2027-05-08',
  endDate: '2027-05-10',
  days: 3,
  currency: 'EUR',
  destinations: [],
} as unknown as TripDetail;

const activity = (extra: Partial<Activity>): Activity => ({
  id: crypto.randomUUID(),
  tripId: 't1',
  placeId: null,
  cityId: null,
  categoryId: null,
  dayIndex: 0,
  position: 'a0',
  name: 'Atividade',
  address: null,
  lat: null,
  lng: null,
  startTime: null,
  endTime: null,
  durationMinutes: null,
  price: null,
  currency: null,
  priceSource: null,
  officialUrl: null,
  photoUrl: null,
  requiresBooking: false,
  status: 'PLANNED',
  notes: null,
  createdAt: '',
  updatedAt: '',
  ...extra,
});

const actions = { onEdit: vi.fn(), onDuplicate: vi.fn(), onRemove: vi.fn() };

describe('BoardView', () => {
  it('mostra os dias com datas, o grupo sem data e avisa horários sobrepostos', () => {
    const list = [
      activity({ name: 'Coliseu', startTime: '09:00', endTime: '11:30', position: 'a0' }),
      activity({ name: 'Almoço', startTime: '11:00', position: 'a1' }),
      activity({ name: 'Aula de culinária', dayIndex: null }),
    ];
    renderWithProviders(
      [
        {
          path: '/',
          element: (
            <BoardView
              trip={trip}
              days={buildItineraryDays(trip, list)}
              activities={list}
              categories={[]}
              actions={actions}
              onAdd={vi.fn()}
              onWishlist={vi.fn()}
              onOpenDay={vi.fn()}
            />
          ),
        },
      ],
      '/',
    );
    expect(screen.getByRole('heading', { name: 'Dia 1, sáb 8 mai' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dia 3, seg 10 mai' })).toBeInTheDocument();
    expect(screen.getByText(/"Coliseu" termina depois do início de "Almoço"/)).toBeInTheDocument();
    expect(screen.getByText('Aula de culinária')).toBeInTheDocument();
    expect(screen.getByText(/1 atividade esperando um dia/)).toBeInTheDocument();
  });
});

describe('CalendarView', () => {
  it('coloca as atividades na data certa e abre o dia ao clicar', async () => {
    const onOpenDay = vi.fn();
    const list = [activity({ name: 'Vaticano', dayIndex: 1, startTime: '08:30' })];
    renderWithProviders(
      [
        {
          path: '/',
          element: (
            <CalendarView
              days={buildItineraryDays(trip, list)}
              activities={list}
              onOpenDay={onOpenDay}
            />
          ),
        },
      ],
      '/',
    );
    expect(screen.getByRole('heading', { name: 'Maio de 2027' })).toBeInTheDocument();
    const day2 = screen.getByRole('button', { name: 'Abrir dia 2' });
    expect(day2).toHaveTextContent('08:30 Vaticano');
    day2.click();
    expect(onOpenDay).toHaveBeenCalledWith(1);
  });

  it('explica que precisa de data de início', () => {
    const noDates = { ...trip, startDate: null } as TripDetail;
    renderWithProviders(
      [
        {
          path: '/',
          element: (
            <CalendarView days={buildItineraryDays(noDates)} activities={[]} onOpenDay={vi.fn()} />
          ),
        },
      ],
      '/',
    );
    expect(screen.getByText('Calendário precisa de datas')).toBeInTheDocument();
  });
});
