# Deploy on Cloudflare Workers + D1

Production runs on **Cloudflare Workers** at **https://financely.vanvelzen.dev**, with **D1** (SQLite) as the database.

Local `yarn dev` uses the same stack: Vite + `@cloudflare/vite-plugin`, Wrangler local D1, and the custom worker entry in `src/server.ts`.

## Prerequisites

- Cloudflare account with the `vanvelzen.dev` zone
- Wrangler logged in (`wrangler login`)
- D1 database created and bound as `DB` in `wrangler.jsonc`
- `BETTER_AUTH_SECRET` (32+ random bytes) set as a Worker **secret**

## One-time D1 setup

1. Create the database (if you have not already):

   ```bash
   wrangler d1 create financely
   ```

2. Either paste the `database_id` into `wrangler.jsonc`, or run **`yarn d1:sync-config`** after `wrangler login`. Production deploys keep the placeholder in git; **`yarn build:cf`** patches **`dist/server/wrangler.json`** on Cloudflare Workers Builds (see below).

3. **Remote** D1 schema is applied automatically on each production deploy (`yarn deploy:dist` / Workers Builds deploy command). To run manually:

   ```bash
   yarn d1:sync-config          # resolves placeholder database_id in wrangler.jsonc
   yarn db:d1:migrate:remote    # sync + apply pending migrations
   ```

4. For local dev / preview against local D1:

   ```bash
   yarn db:d1:migrate:local
   ```

Prisma migrations live under `prisma/migrations/`. Both `db:d1:migrate:local` and `db:d1:migrate:remote` apply SQL via Wrangler and track progress in D1 table `_financely_schema_migrations` — only **pending** migrations run; existing production DBs are **baselined** by schema checks when the tracker is empty.

**Remote migrate requires auth:** run `npx wrangler login` in an interactive terminal before `yarn db:d1:migrate:remote`, or set `CLOUDFLARE_API_TOKEN`. If you see a `CLOUDFLARE_API_TOKEN` error, your Wrangler session is missing or expired.

## DNS and custom domain

1. In **DNS** for `vanvelzen.dev`, point `financely` at your Worker (or attach the hostname in the Worker dashboard).
2. Set **`BETTER_AUTH_URL`** to `https://financely.vanvelzen.dev`.

Avoid attaching the same hostname to two Cloudflare products (Pages and a Worker route), which can cause edge errors.

## Environment variables

Use **`wrangler.jsonc` → `vars`** for non-secret values that must stay in sync with deploys (see Cloudflare’s “Update your Wrangler configuration” banner when you edit vars only in the dashboard). Set **secrets** in the Worker UI (**Settings → Variables and secrets**) or via `wrangler secret put`.

| Variable                      | Where             | Example / notes                                                     |
| ----------------------------- | ----------------- | ------------------------------------------------------------------- |
| `NODE_ENV`                    | `vars`            | `production`                                                        |
| `BETTER_AUTH_URL`             | `vars`            | `https://financely.vanvelzen.dev` (no trailing slash)               |
| `ENABLE_EMAIL_PASSWORD`       | `vars`            | `true`                                                              |
| `ENABLE_MAGIC_LINK`           | `vars`            | `true` when Resend is configured                                    |
| `EMAIL_FROM`                  | `vars`            | `Financely <noreply@vanvelzen.dev>` on a **verified** Resend domain |
| `BETTER_AUTH_TRUSTED_ORIGINS` | `vars` (optional) | Comma-separated extra origins for redirects                         |
| `RATE_LIMIT_DISABLED`         | `vars`            | `false`                                                             |
| `BETTER_AUTH_SECRET`          | **secret**        | Required                                                            |
| `RESEND_API_KEY`              | **secret**        | Required for magic link, verification, and password reset emails    |

Auth UI feature flags read **`ENABLE_*` at runtime** (with optional `VITE_*` overrides locally). You do not need duplicate `VITE_ENABLE_*` vars in production.

You do **not** set `DATABASE_URL` in production; Prisma uses the **`DB`** D1 binding via `@prisma/adapter-d1`.

Copy other flags from [`.env.example`](../.env.example) if you enable OAuth providers.

## One-shot production seed

After migrations, seed once against remote D1. Use a machine with Wrangler access and production secrets, or run seed logic via a controlled admin path documented in your runbook.

Guards from `.env.example` still apply (`SEED_ALLOW_IN_PRODUCTION`, etc.). Do not run `yarn seed` on every deploy.

## Build and deploy

**Production** uses **Cloudflare Workers Builds** (Git on `main` → build → deploy). **GitHub Actions** only runs tests (no Worker deploy).

### Cloudflare Workers Builds (production)

Use the **built** Worker config, not repo-root `wrangler.jsonc`:

| Setting            | Value                                                          |
| ------------------ | -------------------------------------------------------------- |
| **Build command**  | `corepack enable && yarn install --immutable && yarn build:cf` |
| **Deploy command** | `yarn deploy:dist`                                             |

`yarn build:cf` runs Vite, then **`maybe-patch-deploy-wrangler`**: on Cloudflare’s build image it resolves your financely D1 id (via project variable **`D1_DATABASE_ID`** or `wrangler d1 list` using Workers CI auth) and patches **`dist/server/wrangler.json`**. Without that patch you will see error **10181** (placeholder `00000000-…`).

Optional Worker project variables:

| Variable         | Purpose                                                    |
| ---------------- | ---------------------------------------------------------- |
| `D1_DATABASE_ID` | Financely D1 UUID — avoids `wrangler d1 list` during build |

**`yarn deploy:dist`** runs **`yarn db:d1:migrate:remote`** (applies any new `prisma/migrations/*` to production D1), then **`wrangler deploy`**.

### Local deploy

```bash
yarn deploy
```

(`yarn deploy` = `yarn build:cf` then `yarn deploy:dist` — patch D1 id, migrate remote D1, deploy Worker.)

### GitHub Actions (`.github/workflows/ci.yml`)

Quality gates only — **not** deploy:

1. **`check`** — `yarn check` (always)
2. **`e2e-smoke`** — after **check** passes (app changes only): prepare local D1 + Playwright smoke

Docs-only changes skip **e2e-smoke**.

### Post-deploy checks

- `GET /login` returns **200**
- Sign in with the seeded account
- Workers logs show no Prisma / D1 errors on first request

## Local development

```bash
cp .env.example .env
yarn db:d1:migrate:local
yarn dev
```

Vitest still uses file SQLite (`DATABASE_URL` in test global setup), not D1.

Playwright e2e runs `yarn test:e2e:prepare` before tests: it resets **local D1** at `.wrangler/e2e` (one Wrangler bootstrap + `prisma migrate deploy` via `yarn db:d1:migrate:local`), seeds the test user, writes **`.dev.vars`** (Workers runtime secrets for Vite dev — see [`.dev.vars.example`](../.dev.vars.example)), then Playwright starts Vite on port **3100** with the same persist path. Remote D1 deploy still uses per-migration `wrangler d1 execute --remote`.

## Auth without email (for now)

- Sign in with the **seeded** user works with email/password.
- **Register** on production is not the supported path until Resend (or another provider) is wired.
- Keep magic link **disabled** in production until email works.

## Troubleshooting

| Symptom                                     | Things to check                                                                                                                                                               |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **500** on all routes                       | D1 binding `DB`; migrations applied; `BETTER_AUTH_SECRET` set; Worker logs                                                                                                    |
| **500** on auth                             | Prisma D1 adapter; schema applied to D1; cookie / `BETTER_AUTH_URL` origin                                                                                                    |
| Deploy **10181** (D1 not found)             | Deploy must use `dist/server/wrangler.json`; run `yarn build:cf` (patches on CF Builds) or `yarn d1:patch-deploy-wrangler`; set `D1_DATABASE_ID` on CF or in `wrangler.jsonc` |
| Deploy **10021** (`.prisma/client/default`) | SSR build must bundle Prisma (`vite/prisma-client-workerd-resolve.ts`); run `yarn prisma:generate` before `yarn build:cf`                                                     |
| **Deploy needs D1 / API token**             | On Workers Builds: set **`D1_DATABASE_ID`** on the project or ensure **`yarn build:cf`** runs before deploy; deploy **`dist/server/wrangler.json`**                           |
| Build fails                                 | Yarn 4 `--immutable`; `yarn prisma:generate` before build                                                                                                                     |
| **1102** CPU limit                          | Duplicate hostname / route; heavy work on edge                                                                                                                                |

## Legacy: Railway / Nitro

[`railway.toml`](../railway.toml) and the old Nitro `node .output/server/index.mjs` flow are obsolete for production. The app targets **TanStack Start + Cloudflare Vite plugin + Wrangler**, not `nitro()` node-server.
