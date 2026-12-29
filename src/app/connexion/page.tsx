import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CptConnexion } from "@/ecrans/cpt/CptConnexion/CptConnexion";
import { Textes } from "@/i18n/Textes";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cpt.CptConnexion");
  return { title: t("ongletTitre") };
}

export default function PageConnexion() {
  return (
    <Textes lots={["cpt"]}>
      <CptConnexion />
    </Textes>
  );
}
