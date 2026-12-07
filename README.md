# Travel Planner

Planejador de viagens pessoal e genérico: destinos, roteiro diário, transportes, orçamento e despesas de qualquer viagem, ligados entre si. Plano do produto e fases: [docs/plano.md](docs/plano.md).

Estado atual: **Fase 3 (financeiro)**. Além de viagens, destinos, lugares, roteiro dia a dia, calendário e mapa: orçamento por cidade e categoria, custos previstos, despesas com câmbio registrado, conversor de moedas e cofrinho mensal por viagem.

## Stack

| Camada        | Tecnologia                                                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Front         | React 19, Vite, TypeScript, Tailwind CSS 4, componentes no estilo shadcn/ui (Radix), React Router, TanStack Query, React Hook Form + Zod |
| API           | NestJS 12 (ESM), Drizzle ORM, PostgreSQL 16                                                                                              |
| Compartilhado | `@travel/contracts`: schemas Zod usados pelo front e pela API                                                                            |
| Monorepo      | npm workspaces + Turborepo                                                                                                               |
| Testes        | Vitest (unitários e integração contra Postgres real), Testing Library                                                                    |
| Hospedagem    | Vercel (Hobby) + Neon (Postgres gratuito)                                                                                                |

Regra do projeto: **apenas APIs públicas e gratuitas**. Veja [docs/adr/0001-arquitetura.md](docs/adr/0001-arquitetura.md).

## Rodando localmente

Requisitos: Node 22+ (já vem com npm) e Docker (ou um Postgres 16 local).

```bash
npm install
npm run db:up                               # sobe o Postgres em localhost:5432
cp apps/api/.env.example apps/api/.env      # ajuste JWT_ACCESS_SECRET
npm run db:migrate                          # aplica as migrations
npm run dev                                 # API em :4310 e front em :5173
```

Abra http://localhost:5173. O front encaminha `/api` para a API (proxy do Vite), então o cookie de sessão fica no mesmo domínio.

A API usa a porta 4310, pouco usada por outros projetos. Para trocar, defina `PORT` em `apps/api/.env`; o front lê o mesmo arquivo e acompanha a porta.

## Scripts

| Comando               | O que faz                                                            |
| --------------------- | -------------------------------------------------------------------- |
| `npm run dev`         | API e front em modo watch                                            |
| `npm run build`       | Build de todos os pacotes                                            |
| `npm run typecheck`   | Checagem de tipos                                                    |
| `npm run lint`        | Lint                                                                 |
| `npm test`            | Testes unitários                                                     |
| `npm run test:e2e`    | Testes de integração da API (precisa do banco `travel_planner_test`) |
| `npm run db:generate` | Gera migration a partir de `apps/api/src/db/schema.ts`               |
| `npm run db:migrate`  | Aplica migrations pendentes                                          |
| `npm run db:studio`   | Abre o Drizzle Studio para ver e editar os dados                     |
| `npm run db:down`     | Desliga o Postgres do Docker (os dados continuam no volume)          |

Para instalar um pacote numa das partes do monorepo, use `-w`: `npm install date-fns -w @travel/web`.

> Se o `npm install` falhar com `Cannot read properties of null (reading 'edgesOut')` ao adicionar um pacote novo, é um bug conhecido do npm 10. Atualize com `npm install -g npm@11` e repita.

Para os testes de integração, crie o banco de teste uma vez:

```bash
docker exec -it travel-planner-db createdb -U travel travel_planner_test
```

Ou defina `TEST_DATABASE_URL` apontando para outro banco.

## Estrutura

```text
apps/
  api/            NestJS: módulos por domínio em src/, migrations em drizzle/
  web/            React: features/ por área do produto, components/ui/ para o design system
packages/
  contracts/      schemas Zod e tipos compartilhados
docs/             plano, decisões (ADRs) e guia de deploy
```

## Integrações externas

Todas gratuitas e sem chave, atrás de portas substituíveis. Detalhes, limites e como trocar de fornecedor em [docs/integracoes.md](docs/integracoes.md).

## Autenticação

- Access token JWT de 15 minutos, mantido só em memória no front.
- Refresh token opaco de 30 dias em cookie `httpOnly`, `SameSite=Lax`, restrito a `/api/auth`. No banco fica só o hash SHA-256.
- Cada renovação gira o token. Reusar um token antigo revoga todas as sessões daquela família; dentro de 15 segundos o reuso é tratado como duas abas renovando ao mesmo tempo.
- Senhas com Argon2id. Login responde igual para e-mail inexistente e senha errada.
- Limite de 10 tentativas por minuto em cadastro e login.

## Deploy

Veja [docs/deploy.md](docs/deploy.md).
