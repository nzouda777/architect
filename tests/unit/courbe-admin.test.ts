import { expect, it } from "vitest";
import { echelle, tracerCourbe } from "@/ecrans/admin/Admin/courbe";

it("l'échelle est ronde, au-dessus du sommet, et se coupe en quatre entiers", () => {
  expect([0, 3, 5, 17, 90, 100, 101, 4600, 9999].map(echelle)).toEqual([4, 4, 8, 20, 100, 100, 200, 5000, 10_000]);
  for (let n = 0; n < 3000; n++) {
    expect(echelle(n)).toBeGreaterThanOrEqual(n);
    expect(echelle(n) % 4).toBe(0);
  }
});
it("un jour sans mesure reste un trou, et le sommet est à sa place", () => {
  const c = tracerCourbe([{ jour: 5, valeur: 50 }, { jour: 1, valeur: 0 }, { jour: 2, valeur: 100 }], []);
  expect(c.ligne).toBe("M44 220L190.5 20M630 120");
  expect(c.sommet).toEqual({ jour: 2, valeur: 100, x: 190.5, y: 20 });
});
it("un seul jour, ou aucun, ne casse rien", () => {
  for (const c of [tracerCourbe([{ jour: 1, valeur: 7 }], [{ jour: 30, valeur: 900 }]), tracerCourbe([], [])]) expect(JSON.stringify(c)).not.toMatch(/null,"y|NaN|Infinity/);
  // Un jour du mois d'avant qui n'est pas dessiné ne change pas l'échelle.
  expect(tracerCourbe([{ jour: 1, valeur: 7 }], [{ jour: 30, valeur: 900 }]).graduations[0]!.valeur).toBe(8);
});
