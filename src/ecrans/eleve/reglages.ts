export const TAILLES = ["normale", "grande", "tres_grande"] as const;
export type Taille = (typeof TAILLES)[number];
export const BASCULES = ["voix", "lettres", "contraste", "calme", "temps", "sons"] as const;
export type Bascule = (typeof BASCULES)[number];
export type Reglages = Record<Bascule, boolean> & { taille: Taille };
/** Un élève qui n'a encore rien choisi. */
export const REGLAGES: Reglages = { voix: false, lettres: false, contraste: false, calme: false, temps: false, sons: true, taille: "normale" };
