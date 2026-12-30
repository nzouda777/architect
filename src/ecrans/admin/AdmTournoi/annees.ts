export const ANNEES_TOURNOI = ["3", "4", "5", "6"] as const;
export type AnneeTournoi = (typeof ANNEES_TOURNOI)[number];
export const NOM_MAX = 120;

export interface DonneesTournoi {
  /** `mois` : « janvier », pour proposer un nom. */
  depart: { mois: string; annee: AnneeTournoi; debut: string; finale: string };
  /** Les jeux d'Architect prêts. `annee` vide : toutes les années. */
  jeux: { id: string; nom: string; annee: number | null }[];
}
