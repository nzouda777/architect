import { createTranslator } from "next-intl";
import type { ReactElement } from "react";
import { Chargement } from "@/ecrans/fam/Chargement";
import { Textes } from "@/i18n/Textes";
import { messages } from "@/messages";

const attente = createTranslator({ locale: "fr-CA", messages, namespace: "pay.commun" })("attente");
/** Textes des écrans d'abonnement, avec l'attente pendant la lecture. Rien d'autre ne part au navigateur. */
export const PagePay = ({ children }: { children: Promise<ReactElement> }) => (
  <Textes lots={["pay", "cpt"]}>
    <Chargement texte={attente}>{children}</Chargement>
  </Textes>
);
