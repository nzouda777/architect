import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  workers: 2,
  use: { baseURL: process.env.APP_URL ?? "http://localhost:3000", locale: "fr-CA", timezoneId: "America/Toronto" },
  projects: [
    { name: "sessions", testMatch: /sessions\.setup\.ts/ },
    { name: "parcours", testMatch: /\.spec\.ts/, dependencies: ["sessions"] },
  ],
});
