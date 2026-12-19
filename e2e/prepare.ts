import { E2E_D1_PERSIST_DIR, resetE2eD1PersistDir } from "./d1-local";
import { writeWorkspaceIdForSeedUser } from "./helpers/env";
import { loadProjectDotenv } from "./load-dotenv";
import { prepareE2eDatabase } from "./prepare-db";
import { syncDevVarsForE2e } from "./sync-dev-vars";

loadProjectDotenv();

const e2ePort = process.env.PLAYWRIGHT_PORT ?? "3100";
const e2eBaseUrl =
  process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${e2ePort}`;

async function main() {
  process.env.PLAYWRIGHT_E2E = "1";
  process.env.WRANGLER_D1_PERSIST_TO = E2E_D1_PERSIST_DIR;
  syncDevVarsForE2e({ baseUrl: e2eBaseUrl });

  await resetE2eD1PersistDir();
  await prepareE2eDatabase();
  await writeWorkspaceIdForSeedUser();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
