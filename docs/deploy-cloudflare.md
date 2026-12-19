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

2. Either paste the `database_id` into `wrangler.jsonc`, or run **`yarn d1:sync-config`** after `wrangler login`. CI keeps the placeholder in git and patches **`dist/server/wrangler.json`** during **`deploy-cf`** via **`yarn d1:patch-deploy-wrangler`**.

3. Apply schema to **remote** D1 (run after every release that includes new Prisma migrations):

   ```bash
   yarn db:d1:migrate:remote
   ```

4. For local dev / preview against local D1:

   ```bash
   yarn db:d1:migrate:local
   ```

Prisma migrations live under `prisma/migrations/`; the `db:d1:migrate:*` scripts execute each `migration.sql` in order via `wrangler d1 execute`.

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

```bash
corepack enable
yarn install --immutable
yarn build:cf
yarn deploy
```

Or:

```bash
yarn deploy
```

### GitHub Actions (`.github/workflows/ci.yml`)

Pipeline order for app changes:

1. **`check`** — `yarn check` (always)
2. **`e2e-smoke`** — after **check** passes (app changes only): prepare local D1 + Playwright smoke (Playwright Docker image)
3. **`build-cf`** — only when **check** and **e2e-smoke** both succeeded; **`yarn build:cf`** (Vite + PWA only; **no Cloudflare API**)
4. **`deploy-cf`** — only on **push to `main`/`master`** after **build-cf** succeeds; **`yarn d1:patch-deploy-wrangler`**, **`yarn db:d1:migrate:remote`**, then **`wrangler deploy`**

Docs-only changes skip **e2e-smoke**, **build-cf**, and **deploy-cf**.

Repository secrets (Settings → Secrets and variables → Actions):

| Secret                  | Purpose                                                                                                               |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `D1_DATABASE_ID`        | **Deploy only** — financely D1 UUID when `wrangler.jsonc` still has the placeholder (patches the downloaded artifact) |
| `CLOUDFLARE_API_TOKEN`  | **Deploy only** — Wrangler deploy + `yarn db:d1:migrate:remote` (Workers + D1 permissions)                            |
| `CLOUDFLARE_ACCOUNT_ID` | Used with the API token on **`deploy-cf`** only                                                                       |

**`build-cf` uses no repository secrets.** All three values above are scoped to the **`deploy-cf`** job.

Optional: add a GitHub **environment** named `production` on the **deploy-cf** job for approval gates.

Local equivalent:

```bash
yarn deploy
```

(`yarn deploy` runs build → patch `dist/server/wrangler.json` → `wrangler deploy`. Run **`yarn db:d1:migrate:remote`** first when migrations changed.)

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

| Symptom                                     | Things to check                                                                                                           |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **500** on all routes                       | D1 binding `DB`; migrations applied; `BETTER_AUTH_SECRET` set; Worker logs                                                |
| **500** on auth                             | Prisma D1 adapter; schema applied to D1; cookie / `BETTER_AUTH_URL` origin                                                |
| Deploy **10181** (D1 not found)             | Real `database_id` in `wrangler.jsonc` / `dist/server/wrangler.json`; run `yarn d1:sync-config` or set `D1_DATABASE_ID`   |
| Deploy **10021** (`.prisma/client/default`) | SSR build must bundle Prisma (`vite/prisma-client-workerd-resolve.ts`); run `yarn prisma:generate` before `yarn build:cf` |
| **Deploy needs D1 / API token**             | Secrets are only on **`deploy-cf`**; set **`D1_DATABASE_ID`** or **`CLOUDFLARE_API_TOKEN`** + account id                  |
| Build fails                                 | Yarn 4 `--immutable`; `yarn prisma:generate` before build                                                                 |
| **1102** CPU limit                          | Duplicate hostname / route; heavy work on edge                                                                            |

## Legacy: Railway / Nitro

[`railway.toml`](../railway.toml) and the old Nitro `node .output/server/index.mjs` flow are obsolete for production. The app targets **TanStack Start + Cloudflare Vite plugin + Wrangler**, not `nitro()` node-server.
