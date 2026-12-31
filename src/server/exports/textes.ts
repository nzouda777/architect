import "server-only";
import { createTranslator } from "next-intl";
import type { Dire, Feuille } from "@/ecrans/prof-b/composition";
import { messages } from "@/messages";
import { couper, largeurDe, type Police } from "@/server/fichiers/pdf";

// Ce que partagent les trois formats : les textes, les mesures et les tailles. Arial et Helvetica ont les mêmes largeurs : une mesure sert partout.

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "prof-b.fiche" });
export const dire: Dire = (cle, valeurs) => texte(cle, valeurs as never);

/** Marge des feuilles, en points, et largeur utile sur le format lettre. */
export const MARGE = 54;
export const UTILE = 612 - 2 * MARGE;
/** Corps du texte, en points. */
export const corpsDe = (gros: boolean): number => (gros ? 18 : 12);
export const HAUT_CARTE = 158;
/** Côté d'une case de mots cachés. */
export const cote = (colonnes: number, gros: boolean): number => Math.min(gros ? 34 : 28, Math.floor(UTILE / colonnes));

/** La plus grande taille qui tient dans une boîte, sans couper un mot si possible. */
export function tailleQuiTient(paragraphes: readonly string[], police: Police, largeur: number, hauteur: number, max: number, min: number, interligne = 1.25): number {
  for (let t = max; t > min; t--) {
    const entiers = paragraphes.every((p) => p.split(/\s+/).every((mot) => largeurDe(mot, police, t) <= largeur));
    if (entiers && paragraphes.reduce((n, p) => n + couper(p, police, t, largeur).length, 0) * t * interligne <= hauteur) return t;
  }
  return min;
}
export const ECART_CHOIX = 24;
/** Les choix tiennent-ils côte à côte, avec leur case à cocher ? */
export const surUneLigne = (choix: readonly string[], taille: number, largeur: number): boolean => choix.reduce((n, c) => n + largeurDe(c, "normal", taille) + taille + 6 + ECART_CHOIX, 0) <= largeur;
/** Des cartes à découper : ni titre, ni consigne, sinon le verso ne tombe pas derrière le recto. */
export const estPlanche = (f: Feuille): boolean => f.blocs[0]?.genre === "cartes";
export const largeurs = (parts: readonly number[], total: number): number[] => parts.map((p) => (p * total) / parts.reduce((a, b) => a + b, 0));
