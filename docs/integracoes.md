# Integrações externas

Regra do projeto: só serviços públicos e gratuitos, sem chave paga e sem cartão. Cada fornecedor entra como **adaptador** de uma **porta** (interface) em `apps/api/src/integrations`. A regra de negócio só conhece a porta.

## Portas e adaptadores

| Porta               | Adaptadores (em ordem)                                                                 | Usado em                               |
| ------------------- | -------------------------------------------------------------------------------------- | -------------------------------------- |
| `GeocodingProvider` | `PhotonGeocoder` (photon.komoot.io), `NominatimGeocoder` (nominatim.openstreetmap.org) | Busca de cidades ao adicionar destinos |
| `PlacesProvider`    | `OverpassPlacesProvider` (overpass-api.de)                                             | Explorar lugares perto de uma cidade   |

Para trocar de fornecedor, crie um adaptador que implemente a porta e registre-o em `integrations.module.ts`. Nada mais muda.

## Proteções

- **Cache no Postgres** (`provider_cache`): geocodificação por 90 dias, lugares por 7 dias. Coordenadas são arredondadas (cerca de 100 m) para buscas vizinhas reaproveitarem o resultado.
- **Fornecedor fora do ar**: se existir resposta antiga no cache, ela volta marcada como `stale` e a tela avisa. Sem cache, a API responde `503 PROVIDER_UNAVAILABLE` e a tela oferece o cadastro manual.
- **Ritmo**: uma requisição por segundo por fornecedor e por instância, com `User-Agent` próprio, como pedem as políticas do Nominatim e do Photon.
- **Limite por usuário**: 30 buscas por minuto nas rotas `/api/geo/*`.
- **Timeout**: 8 s para geocodificação e 25 s para Overpass.

## Limitações conhecidas

- O OpenStreetMap não traz avaliação, faixa de preço nem preço de entrada. Esses campos ficam vazios e editáveis pelo usuário; o preço informado é salvo com origem `MANUAL`.
- Horário de funcionamento vem da tag `opening_hours` quando existe e pode estar desatualizado.
- Os servidores públicos não têm garantia de disponibilidade. Para mais volume, dá para hospedar Photon e Nominatim próprios (Docker) apontando os adaptadores para eles.
- "Passeios gratuitos" não tem marcação confiável no OSM, então essa categoria existe só para lugares salvos manualmente.

## Atribuição

Os dados de mapas são © colaboradores do OpenStreetMap, licença ODbL. A atribuição aparece nas telas de busca.
