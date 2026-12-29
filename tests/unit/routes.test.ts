import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { route, ROUTES } from "@/routes";

type Ecran = { ecran: string; route?: string };
const ecrans = JSON.parse(readFileSync("reference/ecrans.json", "utf8")) as Ecran[];
/** `/statut?etat=x` et `/statut` sont la même page. */
const chemin = (r: string) => r.split(/[?#]/)[0];

describe("table des routes", () => {
  it("suit reference/ecrans.json", () => {
    const attendues = new Map(ecrans.flatMap((e) => (e.route ? [[e.ecran, chemin(e.route)] as const] : [])));
    for (const [ecran, r] of Object.entries(ROUTES)) expect(r, ecran).toBe(attendues.get(ecran));
  });
  it("n'oublie que les courriels et les pages d'erreur", () => {
    const oublies = ecrans.map((e) => e.ecran).filter((e) => !(e in ROUTES));
    expect(oublies.filter((e) => !e.startsWith("Mel"))).toEqual(["Sit404", "SitPanne"]);
  });
  it("remplit et protège les paramètres", () => {
    expect(route("PrfFiche", { id: "a b/c" })).toBe("/enseignant/eleves/a%20b%2Fc");
    expect(() => route("PrfFiche", { id: "" })).toThrow("PrfFiche");
  });
});
