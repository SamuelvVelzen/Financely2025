/**
 * Applies Prisma migration SQL files to a Cloudflare D1 database (local or remote).
 *
 * Usage:
 *   yarn db:d1:migrate:local
 *   yarn db:d1:migrate:remote
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_WRANGLER_PERSIST_DIR,
  resolveLocalD1DatabaseUrl,
} from "./local-d1-path";

const remote = process.argv.includes("--remote");
const databaseName = process.env.D1_DATABASE_NAME ?? "financely";

function applyLocalD1MigrationsViaPrisma() {
  const persistTo = process.env.WRANGLER_D1_PERSIST_TO?.trim();
  const persistFlag = persistTo ? ` --persist-to="${persistTo}"` : "";
  const resolveRoot = persistTo ?? DEFAULT_WRANGLER_PERSIST_DIR;

  console.log(`[d1] Bootstrapping local database (${resolveRoot})…`);
  execSync(
    `wrangler d1 execute ${databaseName} --local${persistFlag} --command "SELECT 1"`,
    { stdio: "inherit" },
  );

  const databaseUrl = resolveLocalD1DatabaseUrl(resolveRoot);
  console.log("[d1] Applying pending migrations with prisma migrate deploy…");
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
    },
  });
}

if (!remote) {
  applyLocalD1MigrationsViaPrisma();
  console.log("[d1] Migrations applied.");
  process.exit(0);
}

const migrationsRoot = path.join(process.cwd(), "prisma/migrations");
const migrationDirs = fs
  .readdirSync(migrationsRoot)
  .filter((name) => {
    const full = path.join(migrationsRoot, name);
    return fs.statSync(full).isDirectory();
  })
  .toSorted();

for (const dir of migrationDirs) {
  const sqlPath = path.join(migrationsRoot, dir, "migration.sql");
  if (!fs.existsSync(sqlPath)) {
    continue;
  }

  console.log(`[d1] Applying ${dir} (remote)…`);
  execSync(`wrangler d1 execute ${databaseName} --remote --file="${sqlPath}"`, {
    stdio: "inherit",
  });
}

console.log("[d1] Migrations applied.");
