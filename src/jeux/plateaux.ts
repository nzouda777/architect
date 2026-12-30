import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { PropsPlateau } from "./plateau";

interface Entree {
  Plateau: ComponentType<PropsPlateau>;
  /** Montre une bonne réponse jusqu'à « Continuer » au lieu de passer tout de suite à la suite. */
  tenir?: boolean;
}
// Chaque jeu est un fichier à part : il n'est téléchargé que si l'élève l'ouvre.
const questions: Entree = { Plateau: dynamic(() => import("./quiz/Plateau")), tenir: true };
const PLATEAUX: Record<string, Entree> = {
  quiz: questions,
  calcul: questions,
  tri: { Plateau: dynamic(() => import("./tri/Plateau")) },
  paires: { Plateau: dynamic(() => import("./paires/Plateau")) },
  phrase: { Plateau: dynamic(() => import("./phrase/Plateau")) },
  mots: { Plateau: dynamic(() => import("./mots/Plateau")) },
};
export const plateauDe = (modele: string): Entree | null => (Object.hasOwn(PLATEAUX, modele) ? PLATEAUX[modele]! : null);
