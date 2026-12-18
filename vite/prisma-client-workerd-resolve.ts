import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import type { Plugin } from "vite";

const require = createRequire(import.meta.url);

function findGeneratedPrismaClientDir(): string | null {
  const direct = resolve(process.cwd(), "node_modules", ".prisma", "client");
  if (existsSync(direct)) {
    return direct;
  }

  try {
    const packageJson = require.resolve("@prisma/client/package.json");
    const fromPackage = resolve(
      dirname(packageJson),
      "..",
      ".prisma",
      "client",
    );
    if (existsSync(fromPackage)) {
      return fromPackage;
    }
  } catch {
    // @prisma/client not installed yet
  }

  return null;
}

/**
 * Prisma emits bare specifiers like `.prisma/client/default`. Vite treats them
 * as unresolved externals; Workers then fail deploy validation. Point them at
 * the workerd WASM client so Rollup can bundle them.
 */
export function prismaClientWorkerdResolve(): Plugin {
  let prismaDir: string | null = null;

  return {
    name: "prisma-client-workerd-resolve",
    enforce: "pre",
    config() {
      prismaDir = findGeneratedPrismaClientDir();
    },
    resolveId(source) {
      if (!source.startsWith(".prisma/client")) {
        return null;
      }
      if (!prismaDir) {
        return null;
      }

      const subpath =
        source === ".prisma/client"
          ? ""
          : source.slice(".prisma/client/".length);

      if (subpath !== "" && subpath !== "default") {
        const candidate = resolve(prismaDir, subpath);
        if (existsSync(candidate) || existsSync(`${candidate}.js`)) {
          return existsSync(candidate) ? candidate : `${candidate}.js`;
        }
        return null;
      }

      const wasm = resolve(prismaDir, "wasm.js");
      if (existsSync(wasm)) {
        return wasm;
      }

      const fallback = resolve(prismaDir, "default.js");
      return existsSync(fallback) ? fallback : null;
    },
  };
}
