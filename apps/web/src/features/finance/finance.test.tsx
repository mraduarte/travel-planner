import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MoneyField } from '@/components/ui/money-field';
import { jsonResponse, renderWithProviders } from '@/test/render';
import { CurrencyConverter } from './converter';

afterEach(() => vi.unstubAllGlobals());

describe('CurrencyConverter', () => {
  it('converte e mostra a fonte e a data da cotação', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          base: 'EUR',
          date: '2026-12-04',
          rates: { EUR: 1, BRL: 6.25 },
          source: 'frankfurter',
          fetchedAt: '2026-12-07T10:00:00Z',
          stale: false,
        }),
      ),
    );
    renderWithProviders(
      [{ path: '/', element: <CurrencyConverter defaultFrom="EUR" defaultTo="BRL" /> }],
      '/',
    );
    expect(await screen.findByText(/R\$\s?625,00/)).toBeInTheDocument();
    expect(screen.getByText(/Cotação de 4 dez 2026, fonte frankfurter/)).toBeInTheDocument();
  });

  it('avisa quando a cotação está indisponível', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(503, { code: 'PROVIDER_UNAVAILABLE', message: 'indisponível' }),
        ),
    );
    renderWithProviders(
      [{ path: '/', element: <CurrencyConverter defaultFrom="EUR" defaultTo="BRL" /> }],
      '/',
    );
    expect(
      await screen.findByText('Cotação indisponível agora para essa moeda.'),
    ).toBeInTheDocument();
  });
});

describe('MoneyField', () => {
  it('liga cada rótulo ao seu campo', () => {
    renderWithProviders(
      [
        {
          path: '/',
          element: (
            <MoneyField
              label="Valor pago"
              amount="10"
              currency="EUR"
              onAmount={vi.fn()}
              onCurrency={vi.fn()}
            />
          ),
        },
      ],
      '/',
    );
    expect(screen.getByLabelText('Valor pago')).toHaveValue('10');
    expect(screen.getByLabelText('Moeda')).toHaveValue('EUR');
  });
});
