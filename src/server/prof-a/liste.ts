import "server-only";
import { lireTableur, type LigneLue, type RefusFichier as RefusLecture } from "@/server/fichiers/tableur";

// Une liste d'élèves : texte collé, .csv ou .xlsx. La lecture du fichier est commune (`src/server/fichiers/tableur.ts`) ; ici, on n'en tire que des élèves.
// Bornes d'une classe, plus basses que celles d'une école : 700 Ko reçus, 5 Mo décompressés, 500 lignes.

export const TAILLE_MAX = 700 * 1024;
const LIGNES_MAX = 500;
export type RefusFichier = "taille" | "macros" | "colonne" | "vide" | "illisible";
export class FichierRefuse extends Error {
  constructor(readonly raison: RefusFichier) {
    super(raison);
  }
}
const RAISONS: Record<RefusLecture, RefusFichier> = { trop_gros: "taille", trop_de_lignes: "taille", macros: "macros", vide: "vide", format: "illisible", illisible: "illisible" };

export function lireFichier(contenu: Buffer): LigneLue[] {
  const r = lireTableur(contenu, { octets: TAILLE_MAX, decompresse: 5 * 1024 * 1024, lignes: LIGNES_MAX });
  if (!r.ok) throw new FichierRefuse(RAISONS[r.raison]);
  return r.lignes;
}

export interface EleveLu {
  ligne: number;
  prenom: string;
  initiale: string;
  annee: number | null;
}
const PRENOM = /^\p{L}[\p{L}\p{M}'’ -]{0,39}$/u;
const INITIALE = /^\p{L}[\p{L}\p{M}]{0,2}\.$/u;
export const prenomValide = (s: string) => PRENOM.test(s);
export const initialeValide = (s: string) => s === "" || INITIALE.test(s);
const majuscule = (s: string) => s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);
/** « bergeron », « B », « Pe. » : seulement ce qui distingue. Un nom complet est réduit à sa première lettre. */
export function reduire(nom: string): string {
  const s = nom.trim().replace(/^[^\p{L}]+/u, "");
  if (!s) return "";
  const court = /^(\p{L}[\p{L}\p{M}]{0,2})\.$/u.exec(s) ?? /^(\p{L}\p{M}*)$/u.exec(s);
  return `${majuscule((court?.[1] ?? /^\p{L}\p{M}*/u.exec(s)![0]).normalize("NFC"))}.`;
}

/** « Aïcha B. », « Marie-Ève Tremblay » : le dernier mot devient une initiale, le nom n'est jamais gardé. */
export function lireListe(texte: string): EleveLu[] {
  return texte.split(/\r?\n/).slice(0, LIGNES_MAX).flatMap((brut, i) => {
    const mots = brut.normalize("NFC").replace(/^\s*(?:\d{1,3}[.)]\s*|[-•*]\s+)/, "").split(/[\s,;]+/).filter(Boolean);
    if (!mots.length) return [];
    const dernier = mots.length > 1 ? mots.pop()! : "";
    return [{ ligne: i + 1, prenom: majuscule(mots.join(" ")), initiale: reduire(dernier), annee: null }];
  });
}

const cle = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]/g, "");
const est = (...noms: string[]) => (s: string) => noms.includes(cle(s));

/** Cherche la ligne de titres « Prénom », puis « Initiale », « Nom » et « Année » s'ils existent. */
export function lireTableau(lignes: readonly LigneLue[]): EleveLu[] {
  const titres = lignes.slice(0, 20).findIndex((l) => l.cellules.some(est("prenom", "prenoms", "firstname")));
  if (titres < 0) throw new FichierRefuse("colonne");
  const colonnes = lignes[titres]!.cellules;
  const [prenom, initiale, nom, annee] = [est("prenom", "prenoms", "firstname"), est("initiale", "initiales", "initial"), est("nom", "nomdefamille", "lastname"), est("annee", "niveau", "degre", "grade")].map((f) => colonnes.findIndex(f)) as [number, number, number, number];
  const eleves = lignes.slice(titres + 1).flatMap(({ numero, cellules: l }) => {
    const case_ = (n: number) => (n < 0 ? "" : (l[n] ?? "").normalize("NFC").trim());
    if (!case_(prenom) && !case_(nom) && !case_(initiale)) return [];
    const a = Number(/[1-6]/.exec(case_(annee))?.[0] ?? 0);
    // Une seule colonne : « Aïcha B. » peut y être écrit en entier.
    const seul = initiale < 0 && nom < 0 ? lireListe(case_(prenom))[0] : undefined;
    return [{ ligne: numero, prenom: majuscule(seul?.prenom ?? case_(prenom)), initiale: seul?.initiale ?? reduire(case_(initiale) || case_(nom)), annee: a || null }];
  });
  if (!eleves.length) throw new FichierRefuse("vide");
  return eleves;
}
