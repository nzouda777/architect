import { createTranslator } from "next-intl";
import type { ReactElement } from "react";
import { Chargement } from "@/ecrans/fam/Chargement";
import { Textes } from "@/i18n/Textes";
import { messages } from "@/messages";

const attente = createTranslator({ locale: "fr-CA", messages, namespace: "admin" })("attente");
/** Textes de l'administration, avec l'attente pendant la lecture des données. */
export const PageAdmin = ({ children }: { children: Promise<ReactElement> }) => (
  <Textes lots={["admin", "cpt"]}>
    <Chargement texte={attente}>{children}</Chargement>
  </Textes>
);
