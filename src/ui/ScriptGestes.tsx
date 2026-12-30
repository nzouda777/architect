import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import s from "./Formulaire.module.css";
import { scriptGestes } from "./gestes";

/** Dans le cadre de l'application, avant tout le reste. Voir `Formulaire`. */
export async function ScriptGestes() {
  const t = await getTranslations("commun.gestes");
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // Le navigateur cache le nonce après lecture : sans cette mention, React croirait à une différence.
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: scriptGestes({ classe: s.attente ?? "", attente: t("attente"), tard: t("tard") }) }} />;
}
