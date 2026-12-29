import { defineConfig } from "drizzle-kit";

// Sert à `pnpm db:generate` seulement. Les migrations s'appliquent avec `pnpm db:migrate`.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema/index.ts",
  out: "./src/server/db/migrations",
  schemaFilter: ["public"],
});
