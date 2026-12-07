# Instruções para agentes

- Idioma do produto e da documentação: português do Brasil. Não usar travessão (—) em textos.
- Plano do produto: `docs/plano.md`. Decisões: `docs/adr/`.
- Regra de custo zero: só APIs públicas e gratuitas. Nada que exija cartão ou faturamento.
- API em NestJS 12 com ESM: imports relativos terminam em `.js`; testes com Vitest (`vi.fn()`).
- Banco: Drizzle. Altere `apps/api/src/db/schema.ts`, gere migration com `pnpm --filter @travel/api db:generate` e versione a pasta `drizzle/`.
- Validação: schemas Zod em `packages/contracts`, usados no front (zodResolver) e na API (`@Body({ schema })`).
- Toda funcionalidade nova entra com testes: unitários ao lado do código (`*.spec.ts`/`*.test.ts`) e integração da API em `apps/api/test/` contra Postgres real.
- Antes de abrir PR: `pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm test:e2e && pnpm build`.
