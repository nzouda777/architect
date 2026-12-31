import { describe, expect, it } from "vitest";
import { ACTIONS, ARTICLES, fichesAide, GROUPES } from "@/ecrans/site/SitAide/articles";
import { chercher, mots } from "@/ecrans/site/SitAide/recherche";
import { CATALOGUE, FILTRES, jeuDuCatalogue, jeuxDuFiltre } from "@/ecrans/site/SitJeux/jeux";
import { titreStatut, type EtatService, type NomService } from "@/ecrans/site/SitStatut/SitStatut";
import { calculerLicence, ecrireCents, nomTaxes, PROVINCES_CODES } from "@/ecrans/site/licence";
import { messages } from "@/messages";

const lisible = (s: string) => s.replace(/\s/g, " ");

describe("licence d'école", () => {
  it("calcule comme la maquette : 340 élèves au Québec", () => {
    const l = calculerLicence(340, "QC");
    expect(l).toEqual({ sousTotal: 170_000, taxes: 25_458, total: 195_458 });
    expect(lisible(ecrireCents(l.total))).toBe("1 954,58 $");
  });
  it("taxe unique, deux taxes, ou TPS seule", () => {
    expect(calculerLicence(100, "ON").taxes).toBe(6500);
    expect(calculerLicence(100, "BC").taxes).toBe(6000);
    expect(calculerLicence(100, "AB").taxes).toBe(2500);
    expect([nomTaxes("QC"), nomTaxes("NB"), nomTaxes("AB"), nomTaxes("SK"), nomTaxes("MB")]).toEqual(["QC", "TVH", "TPS", "TVP", "MB"]);
  });
  it("reste en cents entiers, partout", () => {
    for (const p of PROVINCES_CODES) for (const n of [1, 3, 17, 333, 100_000]) expect(Object.values(calculerLicence(n, p)).every(Number.isInteger), `${p} ${n}`).toBe(true);
  });
});

describe("recherche d'aide", () => {
  const fiches = fichesAide();
  const premier = (q: string) => chercher(fiches, q)[0]?.cle;
  it("ignore accents, majuscules et élisions", () => {
    expect(mots("L'Élève à l'École, qu'est-ce ?")).toEqual(["eleve", "a", "ecole", "est", "ce"]);
    expect(premier("ACCORD DES PARENTS")).toBe("accord-des-parents");
    expect(chercher(fiches, "élève").map((f) => f.cle)).toEqual(chercher(fiches, "ELEVE").map((f) => f.cle));
  });
  it("trouve par synonyme", () => {
    expect(premier("autorisation de la mère")).toBe("accord-des-parents");
    expect(chercher(fiches, "papier").map((f) => f.cle)).toContain("imprimer-les-cartes");
    expect(premier("une seule tablette")).toBe("jouer-sans-appareil");
  });
  it("chaque article se trouve par son propre titre", () => {
    for (const f of fiches) expect(chercher(fiches, f.titre).slice(0, 3).map((x) => x.cle), f.titre).toContain(f.cle);
  });
  it("rien pour une question vide ou inconnue", () => {
    expect(chercher(fiches, "  ?! ")).toEqual([]);
    expect(chercher(fiches, "xylophone")).toEqual([]);
  });
  it("chaque article est rangé une fois, avec une action", () => {
    expect(Object.values(GROUPES).flat().toSorted()).toEqual([...ARTICLES].toSorted());
    for (const a of ARTICLES) expect(ACTIONS[a], a).toMatch(/^\//);
  });
});

describe("catalogue", () => {
  it("treize jeux, et aucun filtre vide", () => {
    expect(CATALOGUE).toHaveLength(13);
    expect(jeuxDuFiltre("tous")).toHaveLength(13);
    for (const f of FILTRES) expect(jeuxDuFiltre(f).length, f).toBeGreaterThan(0);
  });
  it("un jeu inconnu n'existe pas", () => {
    expect(jeuDuCatalogue("phare")?.essai).toBe("quiz");
    expect(jeuDuCatalogue("constructor")).toBeUndefined();
  });
});

describe("titre de l'état du service", () => {
  const noms: NomService[] = ["jeux", "ia", "connexion", "paiements", "exports"];
  const titre = (...e: EtatService[]) => titreStatut(noms.map((nom, i) => ({ nom, etat: e[i] ?? "en_service" })));
  it("ne dit « tout » que si tout est mesuré", () => {
    expect(titre()).toBe("tout");
    expect(titre("en_service", "inconnu")).toBe("mesure");
    expect(titre("inconnu", "inconnu", "inconnu", "inconnu", "inconnu")).toBe("inconnu");
  });
  it("le pire gagne", () => {
    expect(titre("ralenti", "inconnu")).toBe("ralenti");
    expect(titre("ralenti", "en_panne")).toBe("panne");
  });
});

it("chaque page publique a un titre et une description à elle, courts", () => {
  const pages = Object.values(messages.site).flatMap((e) => ("ongletTitre" in e && "description" in e ? [e] : []));
  expect(pages.length).toBeGreaterThan(10);
  expect(new Set(pages.map((p) => p.ongletTitre)).size).toBe(pages.length);
  expect(new Set(pages.map((p) => p.description)).size).toBe(pages.length);
  expect(pages.filter((p) => p.description.length > 170).map((p) => p.ongletTitre)).toEqual([]);
});
