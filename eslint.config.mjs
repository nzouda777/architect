import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

export default defineConfig([
  ...next,
  ...ts,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  globalIgnores([".pgdata/**", ".brouillons/**", ".captures/**", ".fidelite-parts-*/**", ".next/**", "reference/**", ".fidelite/**", ".claude/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);
