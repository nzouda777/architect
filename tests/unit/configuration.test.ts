import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("l'avis des réglages absents : pour l'administration seulement, avec des noms et jamais une valeur", async () => {
  const secret = "s".repeat(40);
  for (const [nom, valeur] of Object.entries({ NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production", BASE_LOCALE: "", APP_URL: "https://essai.exemple.ca", AUTH_SECRET: secret, HMAC_SECRET: "", RESEND_API_KEY: "", AI_API_KEY: "" })) vi.stubEnv(nom, valeur);
  vi.resetModules();
  const { reglagesManquants } = await import("@/server/admin/configuration");
  const liste = reglagesManquants({ roles: ["administration"] });
  expect(liste.find((m) => m.effet === "connexion")?.noms).toContain("HMAC_SECRET");
  expect(liste.find((m) => m.effet === "courriels")?.noms).toEqual(expect.arrayContaining(["RESEND_API_KEY"]));
  expect(liste.find((m) => m.effet === "ia")?.noms).toEqual(["AI_API_KEY"]);
  expect(JSON.stringify(liste)).not.toContain(secret);
  for (const role of ["support", "relecture", "finance"] as const) expect(reglagesManquants({ roles: [role] })).toEqual([]);
});
