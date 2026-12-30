import { personnageDe } from "@/ecrans/cpt/personnages";
import { PERSONNAGES, type Personnage } from "@/ui";

// Un personnage choisi dans une liste, jamais une photo. La base garde `{ style: 1, casque: "blanc" }`.
export const STYLES = [PERSONNAGES.soleil, PERSONNAGES.ciel, PERSONNAGES.saumon, PERSONNAGES.menthe, PERSONNAGES.lavande, PERSONNAGES.rose] as const satisfies readonly Personnage[];
export const CASQUES = ["blanc", "jaune", "bleu", "sans"] as const;
export type Casque = (typeof CASQUES)[number];
export const COULEURS_CASQUE: Record<Casque, string | undefined> = { blanc: "#FFFFFF", jaune: "#FFC21A", bleu: "#4A63DB", sans: undefined };

export interface Avatar {
  /** De 1 à 6. */
  style: number;
  casque: Casque;
}
/** Ce qui vient de la base, seulement si c'est dans la liste. */
export function lireAvatar(v: { style: number; casque: string } | null): Avatar | null {
  const casque = CASQUES.find((c) => c === v?.casque);
  return v && casque && STYLES[v.style - 1] ? { style: v.style, casque } : null;
}
export const dessiner = ({ style, casque }: Avatar): Personnage => ({ ...(STYLES[style - 1] ?? STYLES[0]), casque: COULEURS_CASQUE[casque] });
/** Le personnage choisi, sinon le même que sur les écrans d'entrée. */
export const personnageEleve = (id: string, avatar: { style: number; casque: string } | null): Personnage => {
  const a = lireAvatar(avatar);
  return a ? dessiner(a) : personnageDe(id);
};
