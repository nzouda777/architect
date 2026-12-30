import type { ReactNode } from "react";
import { CadrePage } from "@/ecrans/prof-a/Page";
import { messages } from "@/messages";

const textes = messages.ia;
/** Une page enseignant du moteur IA. Voir `CadrePage`. */
export const PageIA = ({ ecran, quoi = "page", ...cadre }: { qui: { nom: string }; ecran: "CoursIA" | "CoursIAAjout" | "StudioIA"; quoi?: keyof typeof textes.chargement; contenu: () => Promise<ReactNode> }) => (
  <CadrePage {...cadre} actif="CoursIA" lots={["ia", "prof-a", "prof-b", "cpt", "sys"]} ecran={ecran} titre={textes[ecran].ongletTitre} quoi={textes.chargement[quoi]} />
);
