"use client";

import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { Bouton, BoutonLien, Rang, RondIcone, Texte, Titre } from "@/ui";
import { PageSysteme } from "../PageSysteme";

/** `reessayer` : refait la page en panne. Ses textes sont dans `commun`, toujours présents : une panne ne charge rien de plus. */
export function SitPanne({ reessayer }: { reessayer?: () => void }) {
  const t = useTranslations("commun.panne");
  return (
    <PageSysteme>
      <RondIcone icone="engrenage" ton="jaune" taille={110} />
      <Titre aspect="vitrine">{t("titre")}</Titre>
      <Texte taille={20}>{t("texte")}</Texte>
      <Rang repartir="centre">
        <Bouton variante="y" grand onClick={reessayer ?? (() => window.location.reload())}>
          {t("reessayer")}
        </Bouton>
        <BoutonLien variante="s" grand href={route("SitStatut")}>
          {t("statut")}
        </BoutonLien>
      </Rang>
    </PageSysteme>
  );
}
