/**
 * Applies Prisma migration SQL files to a Cloudflare D1 database (local or remote).
 *
 * Usage:
 *   yarn db:d1:migrate:local
 *   yarn db:d1:migrate:remote
 *
 * Remote: tracks applied migrations in `_financely_schema_migrations` and only runs pending
 * files (safe on every deploy). Existing production DBs without the tracker are baselined once.
 */
import { execFileSync, execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_WRANGLER_PERSIST_DIR,
  resolveLocalD1DatabaseUrl,
} from "./local-d1-path";

const remote = process.argv.includes("--remote");
const databaseName = process.env.D1_DATABASE_NAME ?? "financely";

const MIGRATIONS_TRACKER_TABLE = "_financely_schema_migrations";

const WRANGLER_CLI = path.join(
  process.cwd(),
  "node_modules/wrangler/bin/wrangler.js",
);

function runWrangler(
  args: string[],
  options?: { jsonStdout?: boolean },
): string {
  const stdout = execFileSync(process.execPath, [WRANGLER_CLI, ...args], {
    encoding: "utf8",
    stdio: options?.jsonStdout ? ["pipe", "pipe", "inherit"] : "inherit",
  });
  return stdout;
}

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

function listMigrationDirs(migrationsRoot: string): string[] {
  return fs
    .readdirSync(migrationsRoot)
    .filter((name) => {
      const full = path.join(migrationsRoot, name);
      return fs.statSync(full).isDirectory();
    })
    .toSorted();
}

type WranglerD1JsonRow = Record<string, unknown>;

function parseWranglerD1JsonRows(stdout: string): WranglerD1JsonRow[] {
  const parsed: unknown = JSON.parse(stdout);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return [];
  }
  const first = parsed[0] as {
    results?: WranglerD1JsonRow[];
    success?: boolean;
  };
  if (!first.success || !Array.isArray(first.results)) {
    return [];
  }
  return first.results;
}

function wranglerRemoteCommand(sql: string): WranglerD1JsonRow[] {
  const stdout = runWrangler(
    ["d1", "execute", databaseName, "--remote", "--json", "--command", sql],
    { jsonStdout: true },
  );
  return parseWranglerD1JsonRows(stdout);
}

function wranglerRemoteFile(sqlPath: string): void {
  runWrangler(["d1", "execute", databaseName, "--remote", "--file", sqlPath]);
}

function sqlLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function ensureRemoteMigrationsTable(): void {
  wranglerRemoteCommand(
    `CREATE TABLE IF NOT EXISTS "${MIGRATIONS_TRACKER_TABLE}" (
  "name" TEXT NOT NULL PRIMARY KEY,
  "applied_at" TEXT NOT NULL DEFAULT (datetime('now'))
);`,
  );
}

function readAppliedRemoteMigrations(): Set<string> {
  const rows = wranglerRemoteCommand(
    `SELECT name FROM "${MIGRATIONS_TRACKER_TABLE}"`,
  );
  const names = new Set<string>();
  for (const row of rows) {
    const name = row.name;
    if (typeof name === "string") {
      names.add(name);
    }
  }
  return names;
}

function recordRemoteMigration(name: string): void {
  wranglerRemoteCommand(
    `INSERT OR IGNORE INTO "${MIGRATIONS_TRACKER_TABLE}" (name) VALUES (${sqlLiteral(name)})`,
  );
}

function remoteHasApplicationTables(): boolean {
  const rows = wranglerRemoteCommand(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'UserInfo' LIMIT 1`,
  );
  return rows.length > 0;
}

function baselineRemoteMigrations(migrationDirs: string[]): void {
  console.log(
    "[d1] Remote database already has schema but no migration tracker; baselining history (no data changes)…",
  );
  for (const dir of migrationDirs) {
    recordRemoteMigration(dir);
    console.log(`[d1]   marked applied: ${dir}`);
  }
}

function applyRemoteD1Migrations(): void {
  const migrationsRoot = path.join(process.cwd(), "prisma/migrations");
  const migrationDirs = listMigrationDirs(migrationsRoot);

  ensureRemoteMigrationsTable();
  let applied = readAppliedRemoteMigrations();

  if (applied.size === 0 && remoteHasApplicationTables()) {
    baselineRemoteMigrations(migrationDirs);
    applied = readAppliedRemoteMigrations();
  }

  let pending = 0;
  for (const dir of migrationDirs) {
    if (applied.has(dir)) {
      continue;
    }

    const sqlPath = path.join(migrationsRoot, dir, "migration.sql");
    if (!fs.existsSync(sqlPath)) {
      continue;
    }

    pending += 1;
    console.log(`[d1] Applying ${dir} (remote)…`);
    wranglerRemoteFile(sqlPath);
    recordRemoteMigration(dir);
  }

  if (pending === 0) {
    console.log("[d1] Remote database is up to date; no pending migrations.");
  } else {
    console.log(`[d1] Applied ${pending} pending migration(s) to remote D1.`);
  }
}

if (!remote) {
  applyLocalD1MigrationsViaPrisma();
  console.log("[d1] Migrations applied.");
  process.exit(0);
}

applyRemoteD1Migrations();
console.log("[d1] Migrations applied.");
