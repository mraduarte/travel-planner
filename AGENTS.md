# Instruções para agentes

- Idioma do produto e da documentação: português do Brasil. Não usar travessão (—) em textos.
- Plano do produto: `docs/plano.md`. Decisões: `docs/adr/`.
- Regra de custo zero: só APIs públicas e gratuitas. Nada que exija cartão ou faturamento.
- API em NestJS 12 com ESM: imports relativos terminam em `.js`; testes com Vitest (`vi.fn()`).
- Banco: Drizzle. Altere `apps/api/src/db/schema.ts`, gere migration com `npm run db:generate` e versione a pasta `drizzle/`.
- Validação: schemas Zod em `packages/contracts`, usados no front (zodResolver) e na API (`@Body({ schema })`).
- Toda funcionalidade nova entra com testes: unitários ao lado do código (`*.spec.ts`/`*.test.ts`) e integração da API em `apps/api/test/` contra Postgres real.
- Gerenciador de pacotes: npm (workspaces). Não use pnpm nem yarn.
- Antes de abrir PR: `npm run format:check && npm run typecheck && npm run lint && npm test && npm run test:e2e && npm run build`.
