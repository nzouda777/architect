import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const alias = {
  "@": fileURLToPath(new URL("./src", import.meta.url)),
  "server-only": fileURLToPath(new URL("./tests/vide.ts", import.meta.url)),
};

export default defineConfig({
  test: {
    maxWorkers: 2,
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
      {
        // Une seule base Postgres embarquée pour toute l'exécution. Pour aller vite sans elle : pnpm test --project unit
        resolve: { alias },
        test: {
          name: "base",
          include: ["tests/base/**/*.test.ts"],
          globalSetup: ["tests/base/demarrage.ts"],
          setupFiles: ["tests/base/adresses.ts", "tests/base/next.ts"],
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
