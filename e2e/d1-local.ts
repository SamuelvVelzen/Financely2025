import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import {
  E2E_D1_PERSIST_DIR,
  resolveLocalD1DatabaseUrl,
  resolveLocalD1SqlitePath,
} from "../scripts/local-d1-path";

export {
  E2E_D1_PERSIST_DIR,
  resolveLocalD1DatabaseUrl,
  resolveLocalD1SqlitePath,
};

export function e2eD1Env(): NodeJS.ProcessEnv {
  const persistTo =
    process.env.WRANGLER_D1_PERSIST_TO?.trim() ?? E2E_D1_PERSIST_DIR;
  return {
    ...process.env,
    PLAYWRIGHT_E2E: "1",
    WRANGLER_D1_PERSIST_TO: persistTo,
  };
}

export function migrateLocalD1() {
  execSync("yarn db:d1:migrate:local", {
    stdio: "inherit",
    env: e2eD1Env(),
  });
}

export async function resetE2eD1PersistDir() {
  const full = path.join(process.cwd(), E2E_D1_PERSIST_DIR);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      fs.rmSync(full, { recursive: true, force: true });
      return;
    } catch (error) {
      const isLast = attempt === 4;
      if (isLast) {
        throw new Error(
          `Could not reset ${full}. Stop any process using the Playwright e2e server on port 3100 and retry.`,
          { cause: error },
        );
      }
      await setTimeout(200 * (attempt + 1));
    }
  }
}
