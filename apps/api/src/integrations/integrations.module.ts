import { Module } from '@nestjs/common';
import { ProviderCacheService } from './cache/provider-cache.service.js';
import { GeoController } from './geo.controller.js';
import { GeoService } from './geo.service.js';
import { NominatimGeocoder } from './nominatim/nominatim.geocoder.js';
import { OverpassPlacesProvider } from './overpass/overpass.places.js';
import { PhotonGeocoder } from './photon/photon.geocoder.js';
import { GEOCODING_PROVIDERS } from './ports/geocoding.port.js';
import { PLACES_PROVIDER } from './ports/places.port.js';

/**
 * Camada de integração: cada fornecedor externo entra como adaptador de uma porta.
 * Para trocar de fornecedor, troque o `useFactory` abaixo; o resto do app não muda.
 */
@Module({
  controllers: [GeoController],
  providers: [
    ProviderCacheService,
    GeoService,
    {
      provide: GEOCODING_PROVIDERS,
      useFactory: () => [new PhotonGeocoder(), new NominatimGeocoder()],
    },
    { provide: PLACES_PROVIDER, useFactory: () => new OverpassPlacesProvider() },
  ],
  exports: [GeoService],
})
export class IntegrationsModule {}
