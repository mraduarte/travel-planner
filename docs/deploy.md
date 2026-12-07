# Deploy na Vercel com Neon

Dois projetos na Vercel apontando para o mesmo repositório, mais um banco no Neon. Tudo nos planos gratuitos.

## 1. Banco (Neon)

1. Crie um projeto no Neon (plano Free) e copie a connection string com `sslmode=require`.
2. Aplique as migrations a partir da sua máquina:

   ```bash
   DATABASE_URL="postgres://...neon.tech/neondb?sslmode=require" pnpm --filter @travel/api db:migrate
   ```

## 2. API

1. Na Vercel, **Add New Project** → este repositório → **Root Directory** `apps/api`.
2. O `apps/api/vercel.json` já define instalação e build do monorepo.
3. Variáveis de ambiente:

   | Variável            | Valor                     |
   | ------------------- | ------------------------- |
   | `NODE_ENV`          | `production`              |
   | `DATABASE_URL`      | connection string do Neon |
   | `JWT_ACCESS_SECRET` | 48+ caracteres aleatórios |
   | `WEB_ORIGIN`        | URL do projeto do front   |

4. Depois do deploy, confira `https://SUA-API.vercel.app/api/health`.

## 3. Front

1. **Add New Project** → mesmo repositório → **Root Directory** `apps/web`.
2. Em `apps/web/vercel.json`, troque `SUA-API.vercel.app` pela URL real da API e faça commit.
3. Pronto: o front chama `/api/...` no próprio domínio e a Vercel encaminha para a API.

## Observações

- No Neon Free o banco desliga após 5 minutos sem uso; a primeira requisição depois disso demora um pouco mais.
- Novas migrations: gere com `pnpm --filter @travel/api db:generate`, faça commit e aplique com `db:migrate` apontando para o Neon antes de publicar o código que depende delas.
