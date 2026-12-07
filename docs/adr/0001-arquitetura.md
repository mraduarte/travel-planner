# ADR 0001: Arquitetura da Fase 0

Data: 2026-12-07. Status: aceita.

## Decisões

1. **Monolito modular em monorepo.** Um front (`apps/web`), uma API (`apps/api`) e contratos compartilhados (`packages/contracts`). Módulos da API conversam pela interface pública dos serviços ou por eventos de domínio, nunca acessando tabelas de outro módulo diretamente.
2. **Custo zero.** Só APIs públicas e gratuitas, sem conta com faturamento ativo. Quando uma cota gratuita acaba, a funcionalidade cai para o modo manual em vez de gerar cobrança.
3. **Drizzle em vez de Prisma.** O Prisma 7 baixa binários de um host externo durante a instalação, o que impedia rodar migrations e testes no ambiente de desenvolvimento assistido. O Drizzle é 100% JavaScript e tem módulo oficial do NestJS (`@nestjs/drizzle`). Migrations ficam versionadas em SQL em `apps/api/drizzle/`.
4. **Validação com Standard Schema.** Os schemas Zod de `@travel/contracts` validam o formulário no front e o corpo da requisição na API (`@Body({ schema })`), com a mesma mensagem de erro nos dois lados.
5. **Mesmo domínio para front e API.** Em dev, o proxy do Vite; na Vercel, um rewrite de `/api/*` no projeto do front. Assim o cookie de sessão é first-party e não depende de cookies de terceiros.
6. **Integrações atrás de portas.** Cada fornecedor externo (geocodificação, lugares, rotas, câmbio, IA) será uma interface no domínio com adaptadores substituíveis. Entra a partir da Fase 1.

## Consequências

- Testes de integração rodam contra Postgres real (local ou serviço do CI), sem mocks de banco.
- O plano gratuito da Vercel é restrito a uso pessoal e não comercial; transformar em SaaS exige revisar hospedagem.
