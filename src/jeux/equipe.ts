// Jouer en équipe, sans texte libre et sans se bloquer. Calcul pur, partagé par le serveur, qui décide, et par la page, qui montre.
// Chacun porte un ou plusieurs indices. Il les ouvre pour toute l'équipe. Les indices d'un camarade absent s'ouvrent à tous.

/** Les jeux qui ont une vraie façon de jouer ensemble. */
export const JEUX_EN_EQUIPE: readonly string[] = ["enquete"];
export const EQUIPE_MIN = 2;
export const EQUIPE_MAX = 4;
/** Sans nouvelle depuis ce délai, un camarade est absent. Plus long que la minuterie d'un onglet caché. */
export const ABSENT_APRES = 90_000;

export interface Coequipier {
  /** Identifiant de la place dans l'équipe, jamais celui de l'élève. */
  membre: string;
  prenom: string;
  moi: boolean;
  la: boolean;
  /** Rangs des indices déjà ouverts pour l'équipe. */
  ouverts: number[];
}
/** Qui porte l'indice `rang`. L'ordre des places ne change pas pendant une partie. */
export function porteur(membres: readonly Coequipier[], rang: number): Coequipier | null {
  const ordre = [...membres].sort((a, b) => (a.membre < b.membre ? -1 : 1));
  return ordre.length ? ordre[rang % ordre.length]! : null;
}
/** Le mien, celui qu'un camarade a déjà ouvert, ou celui d'un absent. */
export function ouvrable(membres: readonly Coequipier[], rang: number): boolean {
  const p = porteur(membres, rang);
  return !p || p.moi || !p.la || p.ouverts.includes(rang);
}

const FORME = /^ouverts:(\d(?:,\d)*)$/;
/** Ce que garde `team_members.clue` : les rangs ouverts, jamais le texte d'un indice. */
export const ecrireOuverts = (rangs: readonly number[]): string | null => (rangs.length ? `ouverts:${[...new Set(rangs)].sort().join(",")}` : null);
export const lireOuverts = (v: string | null): number[] => FORME.exec(v ?? "")?.[1]?.split(",").map(Number) ?? [];

/** Des équipes de trois ou quatre, deux au moins, personne tout seul. `melange` : la liste déjà mêlée. */
export function partager<T>(melange: readonly T[]): T[][] {
  if (melange.length < EQUIPE_MIN) return [];
  const n = Math.ceil(melange.length / EQUIPE_MAX);
  return Array.from({ length: n }, (_, k) => melange.filter((_, i) => i % n === k));
}
