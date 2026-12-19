/**
 * Patches dist/server/wrangler.json when deploy credentials/config are available.
 * Skipped on GitHub Actions when no D1 config (CI does not deploy); runs on Cloudflare Workers Builds and local deploy.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PLACEHOLDER = "00000000-0000-0000-0000-000000000000";

function envValue(key: string): string | undefined {
  const value = process.env[key]?.trim();
  return value ? value : undefined;
}

function wranglerJsoncId(): string | undefined {
  const jsoncPath = path.join(process.cwd(), "wrangler.jsonc");
  if (!fs.existsSync(jsoncPath)) {
    return undefined;
  }
  const jsonc = fs.readFileSync(jsoncPath, "utf8");
  const match = jsonc.match(/"database_id"\s*:\s*"([^"]+)"/);
  return match?.[1];
}

function shouldSkipPatch(): boolean {
  if (process.env.SKIP_D1_PATCH === "1") {
    return true;
  }

  if (envValue("D1_DATABASE_ID")) {
    return false;
  }
  if (envValue("CLOUDFLARE_API_TOKEN")) {
    return false;
  }
  const id = wranglerJsoncId();
  if (id && id !== PLACEHOLDER) {
    return false;
  }

  // GitHub Actions runs tests only; do not call Cloudflare APIs during yarn build:cf there.
  if (process.env.GITHUB_ACTIONS === "true") {
    return true;
  }

  return false;
}

if (shouldSkipPatch()) {
  console.log(
    "[d1] Skipping deploy wrangler patch (no D1 id config in this environment).",
  );
  process.exit(0);
}

execSync("yarn d1:patch-deploy-wrangler", { stdio: "inherit" });
