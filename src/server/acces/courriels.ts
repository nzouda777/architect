import "server-only";
import { createTranslator } from "next-intl";
import { messages } from "@/messages";
import { courrierPret, envoyer } from "@/server/courrier";
import { afficher } from "@/server/courrier/console";
import { reglages } from "@/server/securite/env";

type Gabarit = Exclude<keyof (typeof messages)["courriels"], "signature">;
const traduire = createTranslator({ locale: "fr-CA", messages, namespace: "courriels" });

/** Lien d'une page de l'application. Un jeton va dans le fragment `#`, que le navigateur n'envoie jamais au serveur : il n'est dans aucun journal. */
export const adressePage = (chemin: string, jeton?: string): string => `${reglages().APP_URL}${chemin}${jeton ? `#jeton=${jeton}` : ""}`;

/** Envoie un courriel de connexion. Un échec est noté sans l'adresse : la personne voit « Renvoyer le lien ». */
export async function ecrire(gabarit: Gabarit, a: string, valeurs: Record<string, string | number>, cle?: string): Promise<boolean> {
  try {
    if ((gabarit === "lien" || gabarit === "codeConnexion") && afficher(gabarit, a, String(valeurs[gabarit === "lien" ? "adresse" : "code"])) && !courrierPret()) return true;
    const t = traduire as unknown as (cle: string, valeurs?: Record<string, string | number>) => string;
    await envoyer({ a, sujet: t(`${gabarit}.sujet`, valeurs).replace(/\s+/g, " ").slice(0, 150), texte: `${t(`${gabarit}.corps`, valeurs)}\n\n${t("signature")}`, cle });
    return true;
  } catch {
    console.error(`Courriel « ${gabarit} » non envoyé`);
    return false;
  }
}
