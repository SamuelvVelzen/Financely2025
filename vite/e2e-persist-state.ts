import { E2E_D1_PERSIST_DIR } from "../scripts/local-d1-path";

export function resolvePlaywrightE2ePersistState(): boolean | { path: string } {
  if (process.env.PLAYWRIGHT_E2E !== "1") {
    return true;
  }

  const fromEnv = process.env.WRANGLER_D1_PERSIST_TO?.trim();
  return { path: fromEnv && fromEnv.length > 0 ? fromEnv : E2E_D1_PERSIST_DIR };
}
