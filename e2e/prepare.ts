import { config } from "dotenv";
import { E2E_D1_PERSIST_DIR, resetE2eD1PersistDir } from "./d1-local";
import { writeWorkspaceIdForSeedUser } from "./helpers/env";
import { prepareE2eDatabase } from "./prepare-db";

config({ path: ".env" });

async function main() {
  process.env.PLAYWRIGHT_E2E = "1";
  process.env.WRANGLER_D1_PERSIST_TO = E2E_D1_PERSIST_DIR;

  await resetE2eD1PersistDir();
  await prepareE2eDatabase();
  await writeWorkspaceIdForSeedUser();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
