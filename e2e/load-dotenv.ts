import { config } from "dotenv";
import fs from "node:fs";
import path from "node:path";

/** Loads repo-root `.env` when present (skipped in CI where secrets come from the environment). */
export function loadProjectDotenv() {
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }
  config({ path: envPath, quiet: true });
}
