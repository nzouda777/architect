import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Ecran = { ecran: string; route: string; largeurs: number[] };
const ecrans = JSON.parse(readFileSync("reference/ecrans.json", "utf8")) as Ecran[];

describe("référence", () => {
  it("contient les 187 écrans, sans doublon", () => {
    expect(new Set(ecrans.map((e) => e.ecran)).size).toBe(187);
    expect(ecrans).toHaveLength(187);
  });
  it("a une maquette figée et une largeur pour chaque écran", () => {
    for (const e of ecrans) {
      expect(existsSync(`reference/html/${e.ecran}.html`), e.ecran).toBe(true);
      expect(e.largeurs.length, e.ecran).toBeGreaterThan(0);
    }
  });
});
