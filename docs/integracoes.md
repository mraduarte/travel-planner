# Integrações externas

Regra do projeto: só serviços públicos e gratuitos, sem chave paga e sem cartão. Cada fornecedor entra como **adaptador** de uma **porta** (interface) em `apps/api/src/integrations`. A regra de negócio só conhece a porta.

## Portas e adaptadores

| Porta                  | Adaptadores (em ordem)                                                                 | Usado em                                          |
| ---------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `GeocodingProvider`    | `PhotonGeocoder` (photon.komoot.io), `NominatimGeocoder` (nominatim.openstreetmap.org) | Busca de cidades ao adicionar destinos            |
| `PlacesProvider`       | `OverpassPlacesProvider` (overpass-api.de)                                             | Explorar lugares perto de uma cidade              |
| `ExchangeRateProvider` | `FrankfurterRates` (api.frankfurter.dev, BCE), `OpenErRates` (open.er-api.com)         | Câmbio: conversor, orçamento, despesas e cofrinho |
| `RoutingProvider`      | `OsrmRoutingProvider` (routing.openstreetmap.de, perfis a pé e de carro)               | Deslocamentos do dia a dia no roteiro             |

Para trocar de fornecedor, crie um adaptador que implemente a porta e registre-o em `integrations.module.ts`. Nada mais muda.

## Proteções

- **Cache no Postgres** (`provider_cache`): geocodificação por 90 dias, lugares por 7 dias, rotas por 30 dias, cotações por 12 horas. Coordenadas são arredondadas (cerca de 100 m) para buscas vizinhas reaproveitarem o resultado.
- **Fornecedor fora do ar**: se existir resposta antiga no cache, ela volta marcada como `stale` e a tela avisa. Sem cache, a API responde `503 PROVIDER_UNAVAILABLE` e a tela oferece o cadastro manual.
- **Ritmo**: uma requisição por segundo por fornecedor e por instância, com `User-Agent` próprio, como pedem as políticas do Nominatim e do Photon.
- **Rotas sem roteador**: se o OSRM não responder, `/api/geo/route` devolve uma estimativa por linha reta (fator 1,3 e 4,5 km/h a pé) marcada como `source: "estimate"`, e a tela mostra que é estimativa.
- **Câmbio fora do ar**: vale a última cotação conhecida (marcada como antiga). Sem nenhuma, a despesa fica com "conversão pendente", o resumo lista o que ficou fora dos totais e dá para informar o valor cobrado na moeda da viagem.
- **Limite por usuário**: 30 buscas por minuto nas rotas `/api/geo/*`.
- **Timeout**: 8 s para geocodificação e 25 s para Overpass.

## Limitações conhecidas

- O OpenStreetMap não traz avaliação, faixa de preço nem preço de entrada. Esses campos ficam vazios e editáveis pelo usuário; o preço informado é salvo com origem `MANUAL`.
- Horário de funcionamento vem da tag `opening_hours` quando existe e pode estar desatualizado.
- Os servidores públicos não têm garantia de disponibilidade. Para mais volume, dá para hospedar Photon e Nominatim próprios (Docker) apontando os adaptadores para eles.
- "Passeios gratuitos" não tem marcação confiável no OSM, então essa categoria existe só para lugares salvos manualmente.

## Transportes

Não existe API pública e gratuita de preços de trem, ônibus e voo. Por isso a tela de transportes oferece **links de busca** (Rome2Rio, Google Maps em modo transporte público e Google Flights) já preenchidos com origem, destino e data. O preço que você encontra lá é salvo na opção com a origem informada (informado por você, estimativa ou confirmado). Nenhum preço de transporte é inventado ou raspado de site.

## Mapa (navegador)

O mapa usa MapLibre GL com o estilo `liberty` do OpenFreeMap (`tiles.openfreemap.org`), gratuito e sem chave. A chamada sai direto do navegador, sem passar pela API. Se os tiles não carregarem, o mapa troca para um fundo liso e os marcadores e linhas continuam funcionando, com um aviso na tela.

## Atribuição

Os dados de mapas são © colaboradores do OpenStreetMap, licença ODbL. A atribuição aparece nas telas de busca.
