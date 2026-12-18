// vite.config.ts
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { E2E_D1_PERSIST_TO } from "./e2e/d1-local";
import { prismaClientWorkerdResolve } from "./vite/prisma-client-workerd-resolve";

const playwrightE2e = process.env.PLAYWRIGHT_E2E === "1";

export default defineConfig({
  server: {
    port: 3000,
  },
  plugins: [
    prismaClientWorkerdResolve(),
    cloudflare({
      viteEnvironment: { name: "ssr" },
      persistState: playwrightE2e ? { path: E2E_D1_PERSIST_TO } : true,
    }),
    tanstackStart(),
    viteReact(),
    tailwindcss(),
    tsconfigPaths(),
  ],
  resolve: {
    conditions: ["workerd", "worker", "browser", "module", "import", "default"],
  },
  ssr: {
    noExternal: ["@prisma/client", "@prisma/adapter-d1"],
    resolve: {
      conditions: [
        "workerd",
        "worker",
        "browser",
        "module",
        "import",
        "default",
      ],
    },
  },
  optimizeDeps: {
    exclude: [
      "#tanstack-router-entry",
      "#tanstack-start-entry",
      "tanstack-start-manifest:v",
      "tanstack-start-injected-head-scripts:v",
      "react-icons/hi2",
    ],
  },
});
