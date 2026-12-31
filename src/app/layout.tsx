import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";
import { BarreAttente } from "@/ui/Attente";
import { ScriptGestes } from "@/ui/ScriptGestes";
import { classesPolices } from "@/styles/polices";
import "@/styles/base.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("commun.app");
  return { title: { default: t("nom"), template: `%s | ${t("nom")}` }, description: t("description") };
}

export default async function Racine({ children }: { children: ReactNode }) {
  // Le nonce change à chaque réponse : aucune page n'est écrite d'avance pendant la build.
  await connection();
  return (
    <html lang="fr-CA" className={classesPolices}>
      <body>
        <ScriptGestes />
        <BarreAttente />
        <Textes lots={[]}>{children}</Textes>
      </body>
    </html>
  );
}
