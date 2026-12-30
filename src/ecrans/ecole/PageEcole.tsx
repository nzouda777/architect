import type { ReactElement } from "react";
import { createTranslator } from "next-intl";
import { Chargement } from "@/ecrans/fam/Chargement";
import { Textes } from "@/i18n/Textes";
import { messages } from "@/messages";

const attente = createTranslator({ locale: "fr-CA", messages, namespace: "ecole" })("attente");
/** Textes de l'espace école, avec l'attente pendant la lecture des données. */
export const PageEcole = ({ children }: { children: Promise<ReactElement> }) => (
  <Textes lots={["ecole", "cpt"]}>
    <Chargement texte={attente}>{children}</Chargement>
  </Textes>
);
