// Une commande vise Neon ou l'ordinateur, jamais l'un à la place de l'autre.
import { afterEach, expect, it, vi } from "vitest";
import { choisirBase } from "../../scripts/terminal";

const NEON = "postgresql://proprio:x@ep-essai-123.ca-central-1.aws.neon.tech/neondb?sslmode=require";
const ICI = "postgres://postgres:x@127.0.0.1:54329/architect";
afterEach(() => vi.unstubAllEnvs());

it("sans option : Neon, ou rien", () => {
  vi.stubEnv("DATABASE_URL_DIRECT", NEON);
  expect(choisirBase(["neuf"])).toEqual({ direct: NEON, dev: false, reste: ["neuf"] });
  for (const mauvais of ["", ICI, "n'importe quoi"]) {
    vi.stubEnv("DATABASE_URL_DIRECT", mauvais);
    expect(() => choisirBase([])).toThrow(/^Refusé.*--dev/);
  }
});
it("--dev : jamais Neon, même si .env le contient", () => {
  vi.stubEnv("DATABASE_URL_DIRECT", ICI);
  vi.stubEnv("APP_URL", "https://site-en-ligne.vercel.app");
  expect(choisirBase(["--dev", "neuf"])).toEqual({ direct: ICI, dev: true, reste: ["neuf"] });
  expect(process.env.APP_URL).toBeUndefined();
  vi.stubEnv("DATABASE_URL_DIRECT", NEON);
  let vers = "";
  try {
    vers = choisirBase(["--dev"]).direct;
  } catch (e) {
    vers = String(e);
  }
  expect(vers).not.toContain("neon.tech");
});
