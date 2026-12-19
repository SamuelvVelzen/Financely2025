import fs from "node:fs";
import path from "node:path";

/** Default Miniflare persist root when `wrangler d1 execute --local` has no `--persist-to`. */
export const DEFAULT_WRANGLER_PERSIST_DIR = ".wrangler/state";

/** Fixed local D1 persist directory for Playwright e2e. */
export const E2E_D1_PERSIST_DIR = ".wrangler/e2e";

export function wranglerD1ObjectDir(relativePersistTo: string): string {
  return path.join(
    process.cwd(),
    relativePersistTo,
    "v3",
    "d1",
    "miniflare-D1DatabaseObject",
  );
}

export function resolveLocalD1SqlitePath(relativePersistTo: string): string {
  const objectDir = wranglerD1ObjectDir(relativePersistTo);
  if (!fs.existsSync(objectDir)) {
    throw new Error(
      `Local D1 directory missing at ${objectDir}. Run D1 migrations first.`,
    );
  }

  const sqliteFiles = fs
    .readdirSync(objectDir)
    .filter(
      (name) => name.endsWith(".sqlite") && !name.startsWith("metadata."),
    );

  if (sqliteFiles.length !== 1) {
    throw new Error(
      `Expected exactly one local D1 SQLite file, found: ${sqliteFiles.join(", ") || "(none)"}`,
    );
  }

  return path.join(objectDir, sqliteFiles[0]!);
}

export function resolveLocalD1DatabaseUrl(relativePersistTo: string): string {
  return `file:${resolveLocalD1SqlitePath(relativePersistTo)}`;
}
