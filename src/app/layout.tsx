import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";
import { classesPolices } from "@/styles/polices";
import "@/styles/base.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("commun.app");
  return { title: { default: t("nom"), template: `%s | ${t("nom")}` }, description: t("description") };
}

export default function Racine({ children }: { children: ReactNode }) {
  return (
    <html lang="fr-CA" className={classesPolices}>
      <body>
        <Textes lots={[]}>{children}</Textes>
      </body>
    </html>
  );
}
