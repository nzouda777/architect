import type { ReactElement } from "react";
import { createTranslator } from "next-intl";
import { Textes } from "@/i18n/Textes";
import { messages } from "@/messages";
import { Chargement } from "./Chargement";

const attente = createTranslator({ locale: "fr-CA", messages, namespace: "fam" })("attente");
/** Textes de l'espace famille, avec l'attente pendant la lecture des données. */
export const PageFamille = ({ children }: { children: Promise<ReactElement> }) => (
  <Textes lots={["fam", "cpt"]}>
    <Chargement texte={attente}>{children}</Chargement>
  </Textes>
);
