import fs from "node:fs";
import path from "node:path";

const DEV_VARS_PATH = path.join(process.cwd(), ".dev.vars");

/** Keys injected into the Workers runtime via Wrangler `.dev.vars` during Vite e2e/dev. */
const WORKER_DEV_VAR_KEYS = [
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "RATE_LIMIT_DISABLED",
  "ENABLE_EMAIL_PASSWORD",
  "ENABLE_MAGIC_LINK",
] as const;

function formatDevVarLine(key: string, value: string): string {
  const needsQuotes = /[\s#"'\\]/.test(value);
  return needsQuotes ? `${key}=${JSON.stringify(value)}` : `${key}=${value}`;
}

/**
 * Cloudflare Vite dev runs SSR inside workerd; secrets must live in `.dev.vars`,
 * not only in the shell env passed to the Vite process.
 */
export function syncDevVarsForE2e(options: { baseUrl: string }) {
  const values: Record<string, string> = {
    BETTER_AUTH_SECRET:
      process.env.BETTER_AUTH_SECRET?.trim() ||
      "e2e-test-secret-key-at-least-32-chars-long",
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL?.trim() || options.baseUrl,
    RATE_LIMIT_DISABLED: process.env.RATE_LIMIT_DISABLED?.trim() || "true",
    ENABLE_EMAIL_PASSWORD:
      process.env.ENABLE_EMAIL_PASSWORD?.trim() ??
      (process.env.VITE_ENABLE_EMAIL_PASSWORD !== "false" ? "true" : "false"),
    ENABLE_MAGIC_LINK:
      process.env.ENABLE_MAGIC_LINK?.trim() ??
      (process.env.VITE_ENABLE_MAGIC_LINK !== "false" ? "true" : "false"),
  };

  const lines = WORKER_DEV_VAR_KEYS.map((key) =>
    formatDevVarLine(key, values[key]),
  );

  fs.writeFileSync(DEV_VARS_PATH, `${lines.join("\n")}\n`, "utf8");
}
