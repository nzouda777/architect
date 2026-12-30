import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { refActive } from "@/ref/active";

const introuvable = new Error("404");
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw introuvable;
  },
}));

type Ecran = { ecran: string };
const ecrans = (JSON.parse(readFileSync("reference/ecrans.json", "utf8")) as Ecran[]).map((e) => e.ecran);

describe("garde de /ref", () => {
  it.each([
    [{ FIDELITE: "1" }, true],
    [{ FIDELITE: "1", NODE_ENV: "production" }, true],
    [{ FIDELITE: "1", VERCEL_ENV: "preview" }, true],
    [{}, false],
    [{ FIDELITE: "0" }, false],
    [{ FIDELITE: "true" }, false],
    [{ FIDELITE: "1", VERCEL_ENV: "production" }, false],
  ])("%o donne %s", (env, attendu) => expect(refActive(env)).toBe(attendu));
});

describe("pages /ref", () => {
  afterEach(() => vi.unstubAllEnvs());
  const page = async (ecran: string) => (await import("@/app/ref/[ecran]/page")).default({ params: Promise.resolve({ ecran }) });

  it("répond 404 sans FIDELITE", async () => {
    vi.stubEnv("FIDELITE", "");
    await expect(page("AboGestion")).rejects.toBe(introuvable);
  });
  it("répond 404 en production déployée, même avec FIDELITE", async () => {
    vi.stubEnv("FIDELITE", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    await expect(page("AboGestion")).rejects.toBe(introuvable);
    const composants = (await import("@/app/ref/composants/page")).default;
    expect(() => composants()).toThrow(introuvable);
    const coque = (await import("@/app/ref/composants/[coque]/page")).default;
    await expect(coque({ params: Promise.resolve({ coque: "famille" }) })).rejects.toBe(introuvable);
  });
  it("répond 404 pour un écran inconnu ou un nom d'objet JavaScript", async () => {
    vi.stubEnv("FIDELITE", "1");
    vi.stubEnv("VERCEL_ENV", "");
    await expect(page("Inconnu")).rejects.toBe(introuvable);
    await expect(page("constructor")).rejects.toBe(introuvable);
  });
  it("ne contient que des écrans de la référence, chacun dans un seul lot", async () => {
    const { LOTS } = await import("@/ref/registre");
    const noms = Object.values(LOTS).flatMap((lot) => Object.keys(lot));
    expect(new Set(noms).size).toBe(noms.length);
    for (const n of noms) expect(ecrans).toContain(n);
  });
});
