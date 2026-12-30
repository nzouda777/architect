/** Les réglages connus du modèle « mots ». Les autres modèles n'en ont pas encore. */
export const LETTRES = ["4 à 8", "3 à 6"] as const;
export const NOMBRES = [8, 10, 12] as const;
export type ReglagesMots = { lettres: (typeof LETTRES)[number]; mots: (typeof NOMBRES)[number]; diagonales: boolean; indice: boolean; voix: boolean };
export const DEPART_MOTS: ReglagesMots = { lettres: "4 à 8", mots: 8, diagonales: false, indice: true, voix: true };
export const reglables = (modele: string): boolean => modele === "mots";
