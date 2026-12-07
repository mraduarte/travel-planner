import { Module } from '@nestjs/common';
import { ProviderCacheService } from './cache/provider-cache.service.js';
import { GeoController } from './geo.controller.js';
import { GeoService } from './geo.service.js';
import { NominatimGeocoder } from './nominatim/nominatim.geocoder.js';
import { OsrmRoutingProvider } from './osrm/osrm.routing.js';
import { OverpassPlacesProvider } from './overpass/overpass.places.js';
import { PhotonGeocoder } from './photon/photon.geocoder.js';
import { GEOCODING_PROVIDERS } from './ports/geocoding.port.js';
import { EXCHANGE_RATE_PROVIDERS } from './ports/exchange-rates.port.js';
import { PLACES_PROVIDER } from './ports/places.port.js';
import { FrankfurterRates } from './rates/frankfurter.rates.js';
import { OpenErRates } from './rates/open-er.rates.js';
import { RatesController } from './rates/rates.controller.js';
import { RatesService } from './rates/rates.service.js';
import { ROUTING_PROVIDER } from './ports/routing.port.js';

/**
 * Camada de integração: cada fornecedor externo entra como adaptador de uma porta.
 * Para trocar de fornecedor, troque o `useFactory` abaixo; o resto do app não muda.
 */
@Module({
  controllers: [GeoController, RatesController],
  providers: [
    ProviderCacheService,
    GeoService,
    RatesService,
    {
      provide: EXCHANGE_RATE_PROVIDERS,
      useFactory: () => [new FrankfurterRates(), new OpenErRates()],
    },
    {
      provide: GEOCODING_PROVIDERS,
      useFactory: () => [new PhotonGeocoder(), new NominatimGeocoder()],
    },
    { provide: PLACES_PROVIDER, useFactory: () => new OverpassPlacesProvider() },
    { provide: ROUTING_PROVIDER, useFactory: () => new OsrmRoutingProvider() },
  ],
  exports: [GeoService, RatesService],
})
export class IntegrationsModule {}
