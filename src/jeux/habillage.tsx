import type { ReactNode } from "react";
import { IleBingo, IleCarte, IleCartes, IleEnquete, IleFrise, IleLettres, IleTrous, SceneBingo, SceneCarte, SceneCartes, SceneEnquete, SceneFrise, SceneLettres, SceneTrous } from "@/ecrans/jeux/Jeu/dessins";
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
  lettres: () => ({ fond: "#F6C445", encre: "#141B3D", decor: <SceneLettres />, ile: <IleLettres /> }),
  bingo: () => ({ fond: "#9C2C10", encre: "#FFFFFF", decor: <SceneBingo />, ile: <IleBingo /> }),
  cartes: () => ({ fond: "#8CCB9C", encre: "#0C3A20", decor: <SceneCartes />, ile: <IleCartes /> }),
  trous: () => ({ fond: "#1D6E8F", encre: "#FFFFFF", decor: <SceneTrous />, ile: <IleTrous /> }),
  enquete: () => ({ fond: "#20275E", encre: "#FFFFFF", decor: <SceneEnquete />, ile: <IleEnquete /> }),
  frise: () => ({ fond: "#A33E45", encre: "#FFFFFF", decor: <SceneFrise />, ile: <IleFrise /> }),
  carte: () => ({ fond: "#1D6E8F", encre: "#FFFFFF", decor: <SceneCarte />, ile: <IleCarte /> }),
};
export const habillageDe = (modele: string): Habillage => (HABILLAGES[modele] ?? HABILLAGES.mots!)();
