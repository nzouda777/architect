import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lireAvatar, personnageEleve } from "@/ecrans/eleve/avatar";
import { cheminJeu } from "@/ecrans/eleve/jeux";
import { proposer, PSEUDOS } from "@/ecrans/eleve/pseudos";
import { choisirVoix } from "@/ecrans/eleve/voix";
import { jourPasse, jourPasseTitre } from "@/i18n/jours-passes";

const voix = (lang: string, localService: boolean) => ({ lang, localService, default: false, name: lang, voiceURI: lang }) as SpeechSynthesisVoice;

describe("espace élève", () => {
  it("ne lit jamais avec une voix en ligne", () => {
    expect(choisirVoix([voix("fr-CA", false), voix("en-CA", true)])).toBeNull();
    expect(choisirVoix([voix("fr-FR", true), voix("fr_CA", true), voix("fr-CA", false)])).toMatchObject({ lang: "fr_CA", localService: true });
  });
  it("propose six noms de jeu différents, courts, pour n'importe quel élève", () => {
    expect(new Set(PSEUDOS).size).toBe(PSEUDOS.length);
    for (const p of PSEUDOS) expect(p.length).toBeLessThanOrEqual(40);
    for (let i = 0; i < 500; i++) expect(new Set(proposer(`eleve-${i}`, null)).size).toBe(6);
  });
  it("offre plus de deux mille noms, et garde ceux d'avant", () => {
    expect(PSEUDOS.length).toBe(2401);
    for (const p of ["Renard-des-neiges", "Castor-malin", "Étoile-du-Nord", "Papillon-de-la-baie", "Phoque-des-prés"]) expect(PSEUDOS).toContain(p);
    // Des mots et des traits d'union : ni chiffre, ni espace, ni signe qu'on pourrait détourner.
    for (const p of PSEUDOS) expect(p).toMatch(/^\p{Lu}\p{Ll}+(-\p{L}+)+$/u);
  });
  it("écarte un avatar inconnu", () => {
    expect(lireAvatar({ style: 1, casque: "jaune" })).toEqual({ style: 1, casque: "jaune" });
    expect(lireAvatar({ style: 7, casque: "jaune" })).toBeNull();
    expect(lireAvatar({ style: 1, casque: "url(x)" })).toBeNull();
    expect(personnageEleve("a", null)).toEqual(personnageEleve("a", { style: 0, casque: "jaune" }));
  });
  it("mène chaque modèle à son écran", () => {
    expect(cheminJeu("tri", { defi: "x" })).toBe("/eleve/jeux/marche-du-tri?defi=x");
    expect(cheminJeu("inconnu")).toBe("/eleve/archipel-du-savoir");
  });
  it("dit le jour comme un enfant", () => {
    const ici = new Date("2026-12-30T17:00:00Z");
    expect(["2026-12-30", "2026-12-29", "2026-12-28", "2026-12-18"].map((d) => jourPasse(new Date(`${d}T17:00:00Z`), ici))).toEqual(["aujourd'hui", "hier", "lundi", "le 18 décembre"]);
    expect(jourPasseTitre(new Date("2026-12-18T17:00:00Z"), ici)).toBe("18 décembre");
  });
  it("tutoie, sans emoji, sans prix ni offre", () => {
    const textes = readFileSync("src/messages/fr-CA/eleve.json", "utf8").replace(/"prix":/g, "");
    expect(textes).not.toMatch(/\b(vous|votre|vos)\b/i);
    expect(textes).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(textes).not.toMatch(/\$|abonne|offre|paie|payer|gratuit/i);
  });
});
