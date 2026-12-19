import { PrismaClient } from "@prisma/client";
import { execSync } from "node:child_process";
import { resolveLocalD1DatabaseUrl } from "../scripts/local-d1-path";
import { E2E_D1_PERSIST_DIR, e2eD1Env, migrateLocalD1 } from "./d1-local";
import { loadProjectDotenv } from "./load-dotenv";

loadProjectDotenv();

export function resolveE2eCredentials() {
  return {
    email: (
      process.env.SEED_USER_EMAIL?.trim() || "e2e@financely.local"
    ).toLowerCase(),
    password: process.env.SEED_USER_PASSWORD?.trim() || "e2e-password-123",
  };
}

export function getE2ePersistDir(): string {
  return process.env.WRANGLER_D1_PERSIST_TO?.trim() ?? E2E_D1_PERSIST_DIR;
}

export function getE2eDatabaseUrl(): string {
  return resolveLocalD1DatabaseUrl(getE2ePersistDir());
}

export async function prepareE2eDatabase() {
  const { email, password } = resolveE2eCredentials();

  migrateLocalD1();

  const databaseUrl = getE2eDatabaseUrl();

  const env = {
    ...e2eD1Env(),
    DATABASE_URL: databaseUrl,
    RATE_LIMIT_DISABLED: "true",
    SEED_USER_EMAIL: email,
    SEED_USER_PASSWORD: password,
    NODE_ENV: "development",
  };

  execSync("npx tsx prisma/seed.ts", {
    env,
    stdio: "inherit",
  });

  const prisma = new PrismaClient({
    datasources: { db: { url: databaseUrl } },
  });

  try {
    const userInfo = await prisma.userInfo.findUnique({
      where: { email },
      include: { user: true },
    });
    const userId = userInfo?.user?.id;
    if (!userId) {
      throw new Error(`E2E seed user not found for ${email}`);
    }

    await prisma.wizardProgress.upsert({
      where: {
        userId_wizardId: {
          userId,
          wizardId: "onboarding",
        },
      },
      create: {
        userId,
        wizardId: "onboarding",
        currentStepIndex: 0,
        totalSteps: 1,
        completed: true,
        completedAt: new Date(),
      },
      update: {
        completed: true,
        completedAt: new Date(),
      },
    });
  } finally {
    await prisma.$disconnect();
  }

  process.env.E2E_D1_DATABASE_URL = databaseUrl;
  process.env.SEED_USER_EMAIL = email;
  process.env.SEED_USER_PASSWORD = password;
}
