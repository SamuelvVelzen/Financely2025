/**
 * Applies Prisma migration SQL files to a Cloudflare D1 database (local or remote).
 *
 * Usage:
 *   yarn db:d1:migrate:local
 *   yarn db:d1:migrate:remote
 *
 * Tracks applied migrations in `_financely_schema_migrations` and only runs pending
 * files. Existing DBs without the tracker are baselined by checking schema (not by
 * marking every migration applied). Migrations marked applied but missing schema are
 * re-applied (drift repair).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_WRANGLER_PERSIST_DIR } from "./local-d1-path";

const remote = process.argv.includes("--remote");
const databaseName = process.env.D1_DATABASE_NAME ?? "financely";

const MIGRATIONS_TRACKER_TABLE = "_financely_schema_migrations";

const WRANGLER_CLI = path.join(
  process.cwd(),
  "node_modules/wrangler/bin/wrangler.js",
);

function resolveRoot(): string {
  const persistTo = process.env.WRANGLER_D1_PERSIST_TO?.trim();
  return persistTo ?? DEFAULT_WRANGLER_PERSIST_DIR;
}

function d1LocationArgs(): string[] {
  if (remote) {
    return ["--remote"];
  }
  const persistTo = process.env.WRANGLER_D1_PERSIST_TO?.trim();
  if (persistTo) {
    return ["--local", "--persist-to", persistTo];
  }
  return ["--local"];
}

const PLACEHOLDER_DATABASE_ID = "00000000-0000-0000-0000-000000000000";

function formatWranglerD1ConfigHelp(output: string): string | null {
  const lower = output.toLowerCase();
  if (
    !lower.includes(PLACEHOLDER_DATABASE_ID) &&
    !lower.includes('"code": 7404') &&
    !lower.includes("could not be found")
  ) {
    return null;
  }
  return [
    "Wrangler is targeting a placeholder D1 database_id (00000000-…).",
    "Run `yarn d1:sync-config` (or set D1_DATABASE_ID) so wrangler.jsonc has your real financely UUID.",
    "`yarn db:d1:migrate:remote` runs sync automatically; if this persists, check `wrangler d1 list`.",
  ].join("\n");
}

function formatWranglerAuthHelp(output: string): string | null {
  const lower = output.toLowerCase();
  if (
    !lower.includes("cloudflare_api_token") &&
    !lower.includes("not logged in") &&
    !lower.includes("could not be refreshed")
  ) {
    return null;
  }
  return [
    "Remote D1 migrations need Cloudflare credentials.",
    "In your terminal (interactive): run `npx wrangler login`, then retry `yarn db:d1:migrate:remote`.",
    "Or set CLOUDFLARE_API_TOKEN (and CLOUDFLARE_ACCOUNT_ID if needed) with D1 edit access.",
    "See docs/deploy-cloudflare.md.",
  ].join("\n");
}

function runWrangler(
  args: string[],
  options?: { jsonStdout?: boolean },
): string {
  try {
    const stdout = execFileSync(process.execPath, [WRANGLER_CLI, ...args], {
      encoding: "utf8",
      stdio: options?.jsonStdout ? ["pipe", "pipe", "pipe"] : "inherit",
    });
    return stdout;
  } catch (error) {
    if (!remote) {
      throw error;
    }
    const err = error as { stdout?: string; stderr?: string; message?: string };
    const combined = [err.stdout, err.stderr, err.message]
      .filter((part): part is string => typeof part === "string")
      .join("\n");
    const authHelp = formatWranglerAuthHelp(combined);
    if (authHelp) {
      console.error(authHelp);
      process.exit(1);
    }
    const d1ConfigHelp = formatWranglerD1ConfigHelp(combined);
    if (d1ConfigHelp) {
      console.error(d1ConfigHelp);
      process.exit(1);
    }
    if (options?.jsonStdout && typeof err.stdout === "string" && err.stdout) {
      process.stderr.write(err.stdout);
    }
    throw error;
  }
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

function wranglerCommand(sql: string): WranglerD1JsonRow[] {
  const stdout = runWrangler(
    [
      "d1",
      "execute",
      databaseName,
      ...d1LocationArgs(),
      "--json",
      "--command",
      sql,
    ],
    { jsonStdout: true },
  );
  return parseWranglerD1JsonRows(stdout);
}

function wranglerFile(sqlPath: string): void {
  runWrangler([
    "d1",
    "execute",
    databaseName,
    ...d1LocationArgs(),
    "--file",
    sqlPath,
  ]);
}

function sqlLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function ensureMigrationsTable(): void {
  wranglerCommand(
    `CREATE TABLE IF NOT EXISTS "${MIGRATIONS_TRACKER_TABLE}" (
  "name" TEXT NOT NULL PRIMARY KEY,
  "applied_at" TEXT NOT NULL DEFAULT (datetime('now'))
);`,
  );
}

function readAppliedMigrations(): Set<string> {
  const rows = wranglerCommand(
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

function recordMigration(name: string): void {
  wranglerCommand(
    `INSERT OR IGNORE INTO "${MIGRATIONS_TRACKER_TABLE}" (name) VALUES (${sqlLiteral(name)})`,
  );
}

function hasApplicationTables(): boolean {
  const rows = wranglerCommand(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'UserInfo' LIMIT 1`,
  );
  return rows.length > 0;
}

function tableExists(table: string): boolean {
  const rows = wranglerCommand(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ${sqlLiteral(table)} LIMIT 1`,
  );
  return rows.length > 0;
}

function tableHasColumn(table: string, column: string): boolean {
  const rows = wranglerCommand(`PRAGMA table_info(${sqlLiteral(table)})`);
  return rows.some((row) => row.name === column);
}

/** Returns false when this migration's schema changes are clearly missing. */
function migrationSchemaLooksApplied(
  migrationDir: string,
  sql: string,
): boolean {
  if (
    sql.includes('CREATE TABLE "LedgerAccount"') &&
    !tableExists("LedgerAccount")
  ) {
    return false;
  }
  if (
    sql.includes('"transferDirection"') &&
    tableExists("Transaction") &&
    !tableHasColumn("Transaction", "transferDirection")
  ) {
    return false;
  }
  void migrationDir;
  return true;
}

function baselineMigrations(
  migrationDirs: string[],
  migrationsRoot: string,
): void {
  const label = remote ? "remote" : "local";
  console.log(
    `[d1] ${label} database has schema but no migration tracker; baselining by schema checks…`,
  );
  for (const dir of migrationDirs) {
    const sqlPath = path.join(migrationsRoot, dir, "migration.sql");
    if (!fs.existsSync(sqlPath)) {
      continue;
    }
    const sql = fs.readFileSync(sqlPath, "utf8");
    if (!migrationSchemaLooksApplied(dir, sql)) {
      console.log(
        `[d1]   stopping baseline at ${dir} (schema changes not present)`,
      );
      break;
    }
    recordMigration(dir);
    console.log(`[d1]   marked applied: ${dir}`);
  }
}

function bootstrapLocalDatabase(): void {
  console.log(`[d1] Bootstrapping local database (${resolveRoot()})…`);
  runWrangler([
    "d1",
    "execute",
    databaseName,
    ...d1LocationArgs(),
    "--command",
    "SELECT 1",
  ]);
}

function applyD1Migrations(): void {
  if (!remote) {
    bootstrapLocalDatabase();
  }

  const migrationsRoot = path.join(process.cwd(), "prisma/migrations");
  const migrationDirs = listMigrationDirs(migrationsRoot);

  ensureMigrationsTable();
  let applied = readAppliedMigrations();

  if (applied.size === 0 && hasApplicationTables()) {
    baselineMigrations(migrationDirs, migrationsRoot);
    applied = readAppliedMigrations();
  }

  let pending = 0;
  for (const dir of migrationDirs) {
    const sqlPath = path.join(migrationsRoot, dir, "migration.sql");
    if (!fs.existsSync(sqlPath)) {
      continue;
    }
    const sql = fs.readFileSync(sqlPath, "utf8");
    const schemaOk = migrationSchemaLooksApplied(dir, sql);
    const markedApplied = applied.has(dir);

    if (markedApplied && schemaOk) {
      continue;
    }

    if (markedApplied && !schemaOk) {
      console.log(
        `[d1] Migration ${dir} is recorded but schema is missing; re-applying…`,
      );
    } else {
      pending += 1;
      console.log(`[d1] Applying ${dir} (${remote ? "remote" : "local"})…`);
    }

    wranglerFile(sqlPath);
    recordMigration(dir);
  }

  if (pending === 0) {
    console.log(
      `[d1] ${remote ? "Remote" : "Local"} database is up to date; no pending migrations.`,
    );
  } else {
    console.log(
      `[d1] Applied ${pending} pending migration(s) to ${remote ? "remote" : "local"} D1.`,
    );
  }
}

applyD1Migrations();
console.log("[d1] Migrations applied.");
