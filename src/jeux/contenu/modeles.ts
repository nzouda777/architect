// Les six modèles qu'un enseignant remplit à la main dans le Studio. Bornes : docs/jeux-et-ia.md et `game_templates.ai_limits`.
// Aucun accès au serveur ni à Zod : l'écran, l'aperçu et le serveur s'en servent.

export const MODELES_STUDIO = ["paires", "quiz", "lettres", "bingo", "mots", "cartes"] as const;
export type ModeleStudio = (typeof MODELES_STUDIO)[number];

/** Ce que l'enseignant écrit : un mot et son indice. Le même tableau sert aux six jeux. */
export type LigneStudio = { mot: string; indice: string };
/** Une ligne enregistrée dans `game_items`. */
export type LigneJeu = { prompt: string; answer: string; choices?: string[]; explanation?: string };
export type ContenuJeu = { contenu: Record<string, unknown>; lignes: LigneJeu[] };

/** `mot` : longueur la plus grande de la réponse. `unMot` : ni espace ni chiffre, le jeu se joue lettre par lettre. */
export const BORNES: Record<ModeleStudio, { min: number; max: number; mot: number; lettres: number; unMot: boolean }> = {
  paires: { min: 4, max: 8, mot: 40, lettres: 1, unMot: false },
  quiz: { min: 3, max: 10, mot: 80, lettres: 1, unMot: false },
  lettres: { min: 4, max: 6, mot: 12, lettres: 3, unMot: true },
  bingo: { min: 4, max: 16, mot: 24, lettres: 1, unMot: false },
  mots: { min: 4, max: 8, mot: 10, lettres: 3, unMot: true },
  cartes: { min: 4, max: 20, mot: 80, lettres: 1, unMot: false },
};
export const INDICE_MAX = 160;
export const TITRE_MAX = 80;
export const CASES_BINGO = 16;
/** Une case offerte. Le moteur la coche d'avance. */
export const BONUS = "Bonus";

/** Clé de comparaison : « Maçon » et « macon » sont le même mot. */
export const sansAccents = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .toLowerCase()
    .trim();
/** « Maçon » donne « MACON » : les lettres de la grille de mots cachés. */
export const enGrille = (s: string): string => sansAccents(s).toUpperCase().replace(/[^A-Z]/g, "");

/** Toujours le même mélange pour la même graine : une page rechargée ne change pas le jeu. */
export function melanger<T>(l: readonly T[], graine: string): T[] {
  const suivant = hasard(graine);
  const r = [...l];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(suivant() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
}
export function hasard(graine: string): () => number {
  let n = [...graine].reduce((h, c) => Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0, 2166136261);
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let x = Math.imul(n ^ (n >>> 15), 1 | n);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
