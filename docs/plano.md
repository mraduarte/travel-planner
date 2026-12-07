# Plano do produto

O plano completo (arquitetura, modelagem, integrações, limites das APIs gratuitas e roadmap) é mantido no documento [Travel Planner: análise de requisitos e plano técnico](https://claude.ai/artifact/9eTTCRt1Wxj9a2AQkkizVK).

## Resumo das fases

| Fase                              | Entrega                                                 | Pronto quando                                                             |
| --------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------- |
| 0. Fundação                       | Monorepo, autenticação, banco, CI, design system        | Login funciona ponta a ponta e o CI roda testes contra Postgres real      |
| 1. Estrutura principal (entregue) | Dashboard, viagens, países e cidades, lugares, wishlist | Criar viagem sem datas, adicionar 3 cidades e salvar lugares na wishlist  |
| 2. Planejamento (entregue)        | Roteiro diário, calendário, timeline, mapa              | Mover atividade entre dias reflete na timeline, no calendário e no mapa   |
| 3. Financeiro (entregue)          | Câmbio, orçamento, despesas, cofrinho                   | Adicionar um ingresso ao roteiro altera o orçamento da cidade e da viagem |
| 4. Transportes                    | Trechos, opções com origem do preço, links externos     | Reordenar cidades recria os trechos e preserva reservas com alerta        |
| 5. IA                             | Assistente com ferramentas do backend                   | Responder "quanto custa mais 3 dias aqui" com números do banco e origem   |
| 6. Finalização                    | Checklist, mobile, E2E, desempenho                      | Revisão geral                                                             |

## Mudanças em relação ao documento

- ORM: **Drizzle** no lugar de Prisma ([ADR 0001](adr/0001-arquitetura.md)). Os trechos de schema Prisma no documento servem como modelo conceitual.
