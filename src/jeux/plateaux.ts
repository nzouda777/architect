import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { PropsPlateau } from "./plateau";

interface Entree {
  Plateau: ComponentType<PropsPlateau>;
  /** Montre une bonne réponse jusqu'à « Continuer » au lieu de passer tout de suite à la suite. */
  tenir?: boolean;
  /** Après une erreur, on peut aussi passer à la question suivante : le guide le dit. */
  passer?: boolean;
  /** Un jeu de l'archipel du savoir : étapes et bouton « Écouter » dans l'en-tête. Sa vue porte `fait` et `total`. */
  arcade?: boolean;
}
// Chaque jeu est un fichier à part : il n'est téléchargé que si l'élève l'ouvre.
const questions: Entree = { Plateau: dynamic(() => import("./quiz/Plateau")), tenir: true, passer: true };
const PLATEAUX: Record<string, Entree> = {
  quiz: questions,
  calcul: questions,
  tri: { Plateau: dynamic(() => import("./tri/Plateau")) },
  paires: { Plateau: dynamic(() => import("./paires/Plateau")) },
  phrase: { Plateau: dynamic(() => import("./phrase/Plateau")) },
  mots: { Plateau: dynamic(() => import("./mots/Plateau")) },
  lettres: { Plateau: dynamic(() => import("./lettres/Plateau")), arcade: true, tenir: true },
  bingo: { Plateau: dynamic(() => import("./bingo/Plateau")), arcade: true },
  cartes: { Plateau: dynamic(() => import("./cartes/Plateau")), arcade: true },
  trous: { Plateau: dynamic(() => import("./trous/Plateau")), arcade: true },
  frise: { Plateau: dynamic(() => import("./frise/Plateau")), arcade: true },
  carte: { Plateau: dynamic(() => import("./carte/Plateau")), arcade: true },
  enquete: { Plateau: dynamic(() => import("./enquete/Plateau")), arcade: true },
};
export const plateauDe = (modele: string): Entree | null => (Object.hasOwn(PLATEAUX, modele) ? PLATEAUX[modele]! : null);
