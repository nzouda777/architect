/** Les seuls réglages possibles. L'écran les propose, le serveur les revérifie. */
export const SANS_LIMITE = "sans";
export const DUREES_ECOLE = ["15", "30", "45", "60"] as const;
export const DUREES_FIN = ["30", "60", "90", SANS_LIMITE] as const;
export const HEURES_AVANT = ["07:00", "08:00", "09:00"] as const;
export const HEURES_APRES = ["19:30", "20:00", "21:00"] as const;
export interface Reglages {
  ecole: (typeof DUREES_ECOLE)[number];
  fin: (typeof DUREES_FIN)[number];
  avant: (typeof HEURES_AVANT)[number];
  apres: (typeof HEURES_APRES)[number];
}
export const PROPOSITION: Reglages = { ecole: "30", fin: "60", avant: "07:00", apres: "19:30" };
