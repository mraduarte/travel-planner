import { Injectable } from '@nestjs/common';
import type { CountryReference } from '@travel/contracts';
import worldCountries, { type Countries } from 'world-countries';

// O pacote é CommonJS: em ESM o array chega como default (ou dentro de .default, conforme o loader).
const countries: Countries =
  (worldCountries as unknown as { default?: Countries }).default ??
  (worldCountries as unknown as Countries);

const languageNames = new Intl.DisplayNames(['pt-BR'], { type: 'language' });
const currencyNames = new Intl.DisplayNames(['pt-BR'], { type: 'currency' });

function safeName(names: Intl.DisplayNames, code: string, fallback: string): string {
  try {
    return names.of(code) ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * Referência ISO 3166 de países (dados do pacote world-countries, ODbL).
 * Não é dado de viagem: é carregado em memória e nunca duplicado no banco.
 */
@Injectable()
export class CountryReferenceService {
  private readonly byCode = new Map<string, CountryReference>();
  private readonly sorted: CountryReference[];

  constructor() {
    for (const country of countries) {
      const reference: CountryReference = {
        code: country.cca2,
        name: country.translations.por?.common ?? country.name.common,
        flag: country.flag,
        currencies: Object.entries(country.currencies ?? {}).map(([code, info]) => ({
          code,
          name: safeName(currencyNames, code, info.name),
          symbol: info.symbol ?? null,
        })),
        languages: Object.entries(country.languages ?? {}).map(([code, name]) =>
          safeName(languageNames, code, name),
        ),
        region: country.region,
        lat: country.latlng?.[0] ?? null,
        lng: country.latlng?.[1] ?? null,
      };
      this.byCode.set(reference.code, reference);
    }
    this.sorted = [...this.byCode.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  list(): CountryReference[] {
    return this.sorted;
  }

  find(code: string): CountryReference | undefined {
    return this.byCode.get(code.toUpperCase());
  }

  exists(code: string): boolean {
    return this.byCode.has(code.toUpperCase());
  }
}
