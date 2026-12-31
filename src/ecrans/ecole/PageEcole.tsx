import type { ReactElement } from "react";
import { createTranslator } from "next-intl";
import { Chargement } from "@/ecrans/fam/Chargement";
import { Textes } from "@/i18n/Textes";
import { messages } from "@/messages";

const attente = createTranslator({ locale: "fr-CA", messages, namespace: "ecole" })("attente");
/** Textes de l'espace école, avec l'attente pendant la lecture des données. `paiement` : avec les textes de la caisse. */
export const PageEcole = ({ children, paiement }: { children: Promise<ReactElement>; paiement?: boolean }) => (
  <Textes lots={paiement ? ["ecole", "cpt", "pay"] : ["ecole", "cpt"]}>
    <Chargement texte={attente}>{children}</Chargement>
  </Textes>
);
