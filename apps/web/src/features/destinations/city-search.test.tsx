import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, renderWithProviders } from '@/test/render';
import { CitySearch } from './city-search';

afterEach(() => vi.unstubAllGlobals());

describe('CitySearch', () => {
  it('mostra resultados do OpenStreetMap e envia a cidade com coordenadas', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          results: [
            {
              providerRef: 'osm:relation/1',
              name: 'Veneza',
              displayName: 'Veneza, Vêneto, Itália',
              countryCode: 'IT',
              kind: 'city',
              lat: 45.44,
              lng: 12.33,
            },
          ],
          meta: {
            source: 'photon',
            fetchedAt: '2026-12-07T00:00:00Z',
            cached: false,
            stale: false,
          },
        }),
      ),
    );
    const onPick = vi.fn();
    renderWithProviders(
      [{ path: '/', element: <CitySearch countryCode="IT" onPick={onPick} /> }],
      '/',
    );
    await userEvent.type(screen.getByRole('combobox'), 'Vene');
    await userEvent.click(await screen.findByText('Veneza, Vêneto, Itália'));
    expect(onPick).toHaveBeenCalledWith({
      name: 'Veneza',
      lat: 45.44,
      lng: 12.33,
      providerRef: 'osm:relation/1',
    });
    const url = String((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)![0]);
    expect(url).toContain('countryCode=IT');
  });

  it('permite adicionar só pelo nome quando a busca está fora do ar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(503, {
          statusCode: 503,
          code: 'PROVIDER_UNAVAILABLE',
          message: 'indisponível',
        }),
      ),
    );
    const onPick = vi.fn();
    renderWithProviders(
      [{ path: '/', element: <CitySearch countryCode="IT" onPick={onPick} /> }],
      '/',
    );
    await userEvent.type(screen.getByRole('combobox'), 'Bolonha');
    expect(
      await screen.findByText('A busca de cidades está indisponível agora.'),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: /Adicionar "Bolonha" sem localização/ }),
    );
    expect(onPick).toHaveBeenCalledWith({
      name: 'Bolonha',
      lat: null,
      lng: null,
      providerRef: null,
    });
  });
});
