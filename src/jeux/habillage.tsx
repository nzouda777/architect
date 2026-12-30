import type { ReactNode } from "react";
import { IleCarte, IleFrise, SceneCarte, SceneFrise } from "@/ecrans/jeux/Jeu/dessins";
import { jeu as demo, type IdJeu } from "@/ecrans/jeux/Monde/demonstration";
import { Collines, Ile, SceneJeu } from "@/ecrans/jeux/Monde/dessins";

/** Les couleurs, le décor et l'île d'un jeu. */
export interface Habillage {
  fond: string;
  encre: string;
  decor: ReactNode;
  ile: ReactNode;
}
/** Une île de Monde : son fond, ses collines et sa scène. */
function monde(id: IdJeu): Habillage {
  const { fond, loin, proche } = demo(id);
  return {
    fond,
    encre: "#FFFFFF",
    decor: (
      <>
        <Collines loin={loin} proche={proche} />
        <SceneJeu jeu={id} />
      </>
    ),
    ile: <Ile nom={id} />,
  };
}
const HABILLAGES: Record<string, () => Habillage> = {
  mots: () => monde("mots"),
  quiz: () => monde("phare"),
  calcul: () => monde("calcul"),
  tri: () => monde("tri"),
  paires: () => monde("paires"),
  phrase: () => monde("phrase"),
  frise: () => ({ fond: "#A33E45", encre: "#FFFFFF", decor: <SceneFrise />, ile: <IleFrise /> }),
  carte: () => ({ fond: "#1D6E8F", encre: "#FFFFFF", decor: <SceneCarte />, ile: <IleCarte /> }),
};
export const habillageDe = (modele: string): Habillage => (HABILLAGES[modele] ?? HABILLAGES.mots!)();
