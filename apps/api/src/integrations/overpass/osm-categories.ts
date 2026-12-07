import type { DefaultPlaceCategorySlug } from '@travel/contracts';

/**
 * Filtros de tags do OpenStreetMap para cada categoria padrão.
 * Cada filtro vira uma linha `nwr[...]` na consulta Overpass.
 */
export const OSM_FILTERS: Record<DefaultPlaceCategorySlug, string[]> = {
  attraction: ['["tourism"="attraction"]', '["tourism"="viewpoint"]'],
  museum: ['["tourism"="museum"]', '["tourism"="gallery"]'],
  monument: ['["historic"~"^(monument|memorial|castle|ruins|archaeological_site)$"]'],
  restaurant: ['["amenity"="restaurant"]'],
  cafe: ['["amenity"="cafe"]'],
  bar: ['["amenity"~"^(bar|pub|biergarten)$"]'],
  shop: ['["shop"~"^(clothes|shoes|gift|books|department_store|jewelry|bag|cosmetics)$"]'],
  outlet: ['["shop"="clothes"]["name"~"outlet",i]', '["shop"="outlet"]'],
  mall: ['["shop"="mall"]'],
  market: ['["amenity"="marketplace"]', '["shop"~"^(supermarket|greengrocer)$"]'],
  park: ['["leisure"~"^(park|garden)$"]'],
  beach: ['["natural"="beach"]'],
  experience: ['["tourism"~"^(theme_park|zoo|aquarium)$"]', '["leisure"="water_park"]'],
  // Não existe marcação confiável de "passeio gratuito" no OSM; a categoria é só para lugares salvos.
  'free-tour': [],
  other: ['["tourism"~"^(attraction|museum|viewpoint|gallery)$"]', '["historic"]'],
};

type Tags = Record<string, string | undefined>;

/** Deduz a categoria padrão a partir das tags de um elemento do OSM. */
export function classifyOsmTags(tags: Tags): DefaultPlaceCategorySlug {
  const { tourism, amenity, historic, shop, leisure, natural } = tags;
  const name = (tags.name ?? '').toLowerCase();
  if (tourism === 'museum' || tourism === 'gallery') return 'museum';
  if (
    tourism === 'theme_park' ||
    tourism === 'zoo' ||
    tourism === 'aquarium' ||
    leisure === 'water_park'
  ) {
    return 'experience';
  }
  if (tourism === 'attraction' || tourism === 'viewpoint') return 'attraction';
  if (historic) return 'monument';
  if (amenity === 'restaurant' || amenity === 'fast_food') return 'restaurant';
  if (amenity === 'cafe') return 'cafe';
  if (amenity === 'bar' || amenity === 'pub' || amenity === 'biergarten') return 'bar';
  if (amenity === 'marketplace' || shop === 'supermarket' || shop === 'greengrocer')
    return 'market';
  if (shop === 'mall') return 'mall';
  if (shop === 'outlet' || (shop && name.includes('outlet'))) return 'outlet';
  if (shop) return 'shop';
  if (leisure === 'park' || leisure === 'garden') return 'park';
  if (natural === 'beach') return 'beach';
  return 'other';
}

/** Escapa texto do usuário para uso seguro dentro de uma regex entre aspas na Overpass QL. */
export function escapeOverpassRegex(text: string): string {
  return text.replace(/[\\"]/g, '\\$&').replace(/[.*+?^${}()|[\]]/g, '\\$&');
}
