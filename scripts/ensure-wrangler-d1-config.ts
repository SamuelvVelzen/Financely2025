/**
 * Replaces the placeholder D1 database_id in dist/server/wrangler.json (and locally in wrangler.jsonc).
 *
 * Resolution order:
 * 1. Existing non-placeholder id in wrangler.jsonc
 * 2. D1_DATABASE_ID environment variable
 * 3. `wrangler d1 list --json` (match database_name)
 * 4. `wrangler d1 create <database_name>` if none exists
 *
 * Run via `yarn d1:patch-deploy-wrangler` or `maybe-patch-deploy-wrangler` (end of `yarn build:cf` on Workers Builds).
 * `yarn build:cf` is a Vite build only and does not need Cloudflare credentials.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PLACEHOLDER = "00000000-0000-0000-0000-000000000000";
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function envValue(key: string): string | undefined {
  const value = process.env[key]?.trim();
  return value ? value : undefined;
}

function hasWranglerApiCredentials(): boolean {
  return Boolean(envValue("CLOUDFLARE_API_TOKEN"));
}

function ciMissingD1ConfigError(): Error {
  return new Error(
    [
      "Deploy needs a D1 database id in dist/server/wrangler.json.",
      "Add repository secret D1_DATABASE_ID (UUID from `wrangler d1 list` or the dashboard).",
      "Alternatively set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID so Wrangler can list D1.",
      "See docs/deploy-cloudflare.md — GitHub Actions secrets.",
    ].join(" "),
  );
}

const root = process.cwd();
const wranglerJsoncPath = path.join(root, "wrangler.jsonc");
const distWranglerPath = path.join(root, "dist/server/wrangler.json");

type D1Row = { uuid: string; name: string };

function readWranglerJsonc(): string {
  if (!fs.existsSync(wranglerJsoncPath)) {
    throw new Error(`Missing ${wranglerJsoncPath}`);
  }
  return fs.readFileSync(wranglerJsoncPath, "utf8");
}

function readDatabaseName(jsonc: string): string {
  const match = jsonc.match(/"database_name"\s*:\s*"([^"]+)"/);
  if (!match) {
    throw new Error('Could not find "database_name" in wrangler.jsonc');
  }
  return match[1];
}

function readDatabaseId(jsonc: string): string {
  const match = jsonc.match(/"database_id"\s*:\s*"([^"]+)"/);
  if (!match) {
    throw new Error('Could not find "database_id" in wrangler.jsonc');
  }
  return match[1];
}

function writeDatabaseIdToJsonc(jsonc: string, id: string): string {
  return jsonc.replace(/"database_id"\s*:\s*"[^"]+"/, `"database_id": "${id}"`);
}

function parseD1List(stdout: string): D1Row[] {
  const parsed: unknown = JSON.parse(stdout);
  if (Array.isArray(parsed)) {
    return parsed as D1Row[];
  }
  if (
    parsed &&
    typeof parsed === "object" &&
    Array.isArray((parsed as { result?: unknown }).result)
  ) {
    return (parsed as { result: D1Row[] }).result;
  }
  throw new Error("Unexpected `wrangler d1 list --json` output");
}

function listRemoteD1Databases(): D1Row[] {
  const stdout = execSync("npx wrangler d1 list --json", {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "inherit"],
  });
  return parseD1List(stdout);
}

function createRemoteD1Database(name: string): string {
  const stdout = execSync(`npx wrangler d1 create ${name}`, {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "inherit"],
  });

  const fromLabel = stdout.match(/database_id\s*=\s*"([^"]+)"/i);
  if (fromLabel) {
    return fromLabel[1];
  }

  const fallback = stdout.match(UUID_RE);
  if (fallback) {
    return fallback[0];
  }

  const listed = listRemoteD1Databases().find((row) => row.name === name);
  if (listed) {
    return listed.uuid;
  }

  throw new Error(
    `Created or requested D1 database "${name}" but could not determine database_id.`,
  );
}

function resolveDatabaseId(databaseName: string, currentId: string): string {
  if (currentId !== PLACEHOLDER) {
    return currentId;
  }

  const fromEnv = envValue("D1_DATABASE_ID");
  if (fromEnv) {
    if (!UUID_RE.test(fromEnv)) {
      throw new Error("D1_DATABASE_ID must be a UUID");
    }
    return fromEnv;
  }

  if (process.env.GITHUB_ACTIONS === "true" && !hasWranglerApiCredentials()) {
    throw ciMissingD1ConfigError();
  }

  let databases: D1Row[];
  try {
    databases = listRemoteD1Databases();
  } catch (error) {
    if (process.env.GITHUB_ACTIONS === "true") {
      throw ciMissingD1ConfigError();
    }
    const hint =
      "Log in with `wrangler login`, set CLOUDFLARE_API_TOKEN (CI), or set D1_DATABASE_ID.";
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not list D1 databases. ${hint} ${detail}`, {
      cause: error,
    });
  }

  const existing = databases.find((row) => row.name === databaseName);
  if (existing) {
    return existing.uuid;
  }

  console.log(`[d1] No remote database named "${databaseName}"; creating…`);
  return createRemoteD1Database(databaseName);
}

function patchDistWrangler(databaseName: string, databaseId: string): void {
  if (!fs.existsSync(distWranglerPath)) {
    return;
  }

  const config = JSON.parse(fs.readFileSync(distWranglerPath, "utf8")) as {
    d1_databases?: Array<{
      binding?: string;
      database_name?: string;
      database_id?: string;
    }>;
  };

  const binding = config.d1_databases?.[0];
  if (!binding) {
    return;
  }

  binding.database_name = databaseName;
  binding.database_id = databaseId;
  fs.writeFileSync(distWranglerPath, `${JSON.stringify(config, null, 2)}\n`);
}

function main(): void {
  const jsonc = readWranglerJsonc();
  const databaseName = readDatabaseName(jsonc);
  const currentId = readDatabaseId(jsonc);
  const resolvedId = resolveDatabaseId(databaseName, currentId);

  const persistToJsonc = process.env.GITHUB_ACTIONS !== "true";
  if (persistToJsonc && resolvedId !== currentId) {
    fs.writeFileSync(
      wranglerJsoncPath,
      writeDatabaseIdToJsonc(jsonc, resolvedId),
    );
    console.log(
      `[d1] Updated wrangler.jsonc: "${databaseName}" → ${resolvedId}`,
    );
  } else if (!persistToJsonc && resolvedId !== currentId) {
    console.log(
      `[d1] Resolved "${databaseName}" → ${resolvedId} (CI: dist only, wrangler.jsonc unchanged).`,
    );
  }

  if (!fs.existsSync(distWranglerPath)) {
    if (process.env.GITHUB_ACTIONS === "true") {
      throw new Error(
        `Missing ${distWranglerPath}. Run the Cloudflare build and download the artifact before patching.`,
      );
    }
    console.warn(
      `[d1] No ${distWranglerPath}; updated wrangler.jsonc only (run yarn build:cf to emit deploy config).`,
    );
    return;
  }

  patchDistWrangler(databaseName, resolvedId);
  console.log(`[d1] Patched dist/server/wrangler.json with database_id.`);
}

main();
