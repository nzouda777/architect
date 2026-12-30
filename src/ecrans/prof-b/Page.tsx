import type { ReactNode } from "react";
import { CadrePage } from "@/ecrans/prof-a/Page";
import { messages } from "@/messages";
import type { EntreeEnseignant } from "@/ui";

const textes = messages["prof-b"];
type Ecran = Exclude<keyof typeof textes, "commun" | "erreurs" | "fiche">;

/** Une page du lot « Enseignant : bibliothèque, planification, messages, compte ». Voir `CadrePage`. */
export const PageProfB = ({ ecran, quoi = "page", ...cadre }: { qui: { nom: string }; ecran: Ecran; actif: EntreeEnseignant | null; quoi?: keyof (typeof textes)["erreurs"]; contenu: () => Promise<ReactNode> }) => (
  <CadrePage {...cadre} lots={["prof-b", "prof-a", "cpt", "sys", ...(ecran === "PrfMessages" ? (["fam"] as const) : [])]} ecran={ecran} titre={textes[ecran].ongletTitre} quoi={textes.erreurs[quoi]} />
);
