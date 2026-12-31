import { describe, expect, it } from "vitest";
import { ecrireOuverts, EQUIPE_MAX, EQUIPE_MIN, lireOuverts, ouvrable, partager, porteur, type Coequipier } from "@/jeux/equipe";

const membre = (membre: string, x: Partial<Coequipier> = {}): Coequipier => ({ membre, prenom: membre, moi: false, la: true, ouverts: [], ...x });

describe("jouer en équipe", () => {
  it("chaque indice a un porteur, le même pour tous, quel que soit l'ordre reçu", () => {
    const l = [membre("c", { moi: true }), membre("a"), membre("b")];
    expect([0, 1, 2, 3].map((k) => porteur(l, k)!.membre)).toEqual(["a", "b", "c", "a"]);
    expect(porteur([...l].reverse(), 3)!.membre).toBe("a");
  });
  it("l'indice d'un camarade présent attend ; celui d'un absent s'ouvre", () => {
    const l = [membre("a", { moi: true }), membre("b")];
    expect([ouvrable(l, 0), ouvrable(l, 1)]).toEqual([true, false]);
    expect(ouvrable([l[0]!, membre("b", { la: false })], 1)).toBe(true);
    expect(ouvrable([l[0]!, membre("b", { ouverts: [1] })], 1)).toBe(true);
    expect(ouvrable([l[0]!, membre("b", { ouverts: [3] })], 1)).toBe(false);
  });
  it("jamais bloqué : si tous les autres partent, tout s'ouvre", () => {
    for (let n = EQUIPE_MIN; n <= EQUIPE_MAX; n++) {
      const l = Array.from({ length: n }, (_, i) => membre(String(i), i ? { la: false } : { moi: true }));
      expect([0, 1, 2, 3].every((k) => ouvrable(l, k)), String(n)).toBe(true);
    }
  });
  it("ne garde que des rangs, jamais un texte", () => {
    expect(ecrireOuverts([2, 0, 2])).toBe("ouverts:0,2");
    expect(ecrireOuverts([])).toBeNull();
    expect(lireOuverts("ouverts:0,2")).toEqual([0, 2]);
    for (const faux of [null, "", "Son numéro est pair.", "ouverts:", "ouverts:1,x"]) expect(lireOuverts(faux)).toEqual([]);
  });
  it("partage toute une classe en équipes de deux à quatre, sans oublier personne", () => {
    expect(partager([1])).toEqual([]);
    for (let n = 2; n <= 40; n++) {
      const l = partager(Array.from({ length: n }, (_, i) => i));
      expect(l.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
      for (const e of l) expect(e.length >= EQUIPE_MIN && e.length <= EQUIPE_MAX, `${n} : ${e.length}`).toBe(true);
    }
  });
});
