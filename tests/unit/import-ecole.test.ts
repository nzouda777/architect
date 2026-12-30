import { describe, expect, it } from "vitest";
import { anneeDeClasse, nettoyerInitiale, nettoyerPrenom, reconnaitreLignes, verifierLignes, type LigneImport } from "@/server/ecole/import";

const l = (numero: number, prenom: string, initiale: string, classe: string, enseignant: string | null = null): LigneImport => ({ numero, prenom, initiale, classe, enseignant });
const contexte = { classes: [{ nom: "4e A", annee: 4 }, { nom: "Mixte 3-4", annee: null }], enseignants: ["Mélanie Gagnon"] };

describe("lecture d'une liste d'école", () => {
  it("trouve ses colonnes par leur nom, et ignore les autres", () => {
    const lues = reconnaitreLignes([
      { numero: 1, cellules: ["Liste 2027"] },
      { numero: 2, cellules: ["Code permanent", "Nom", "PRÉNOM", "Classe", "Enseignante"] },
      { numero: 3, cellules: ["KEIN12345678", "Keïta", "Naomi", "4e A", "Mélanie Gagnon"] },
    ]);
    expect(lues).toEqual([l(3, "Naomi", "K.", "4e A", "Mélanie Gagnon")]);
    expect(JSON.stringify(lues)).not.toMatch(/KEIN|Keïta/);
    expect(reconnaitreLignes([{ numero: 1, cellules: ["Prénom", "Classe"] }])).toBeNull();
  });
  it("ne garde qu'une initiale", () => {
    expect(["Keïta", "k", "K.", "Pe.", "pe.", "Roy-Côté", "Li", "", "42"].map(nettoyerInitiale)).toEqual(["K.", "K.", "K.", "Pe.", "Pe.", "R.", "L.", "", ""]);
  });
  it("refuse un prénom qui n'en est pas un", () => {
    expect(["Zoé", "Marie-Ève", "N’Golo", "a@exemple.ca", "4521", "=1+1", "-"].map(nettoyerPrenom)).toEqual(["Zoé", "Marie-Ève", "N'Golo", "", "", "", ""]);
  });
  it("lit l'année d'une classe bien écrite", () => {
    expect(["4e A", "1re B", "4A", "7e A", "4e", "Maternelle"].map(anneeDeClasse)).toEqual([4, 1, null, null, null, null]);
  });
  it("signale un problème par ligne", () => {
    const p = verifierLignes([l(2, "Emma", "P.", "4e A"), l(3, "", "K.", "4e A"), l(4, "Léo", "R.", "4A"), l(5, "Léo", "R.", "4e a", "Inconnu"), l(6, "emma", "p.", "4e A"), l(7, "Emma", "Pe.", "4e A"), l(8, "Emma", "P.", "5e B"), l(9, "Lou", "T.", "Mixte 3-4", "melanie gagnon")], contexte);
    expect([...p]).toEqual([[3, "prenom_manquant"], [4, "classe_inconnue"], [5, "enseignant_inconnu"], [6, "doublon"]]);
  });
});
