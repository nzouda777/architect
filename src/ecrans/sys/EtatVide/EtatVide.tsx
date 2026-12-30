import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { route } from "@/routes";
import { BoutonLien, Carte, CoqueEspace, EntetePage, Rang, RondIcone, Texte, type Utilisateur } from "@/ui";
import css from "./EtatVide.module.css";

export function EtatVide({ utilisateur, classe, apres }: { utilisateur: Utilisateur; classe?: string; apres?: ReactNode }) {
  const t = useTranslations("sys.EtatVide");
  return (
    <CoqueEspace espace="enseignant" actif="PrfDefis" classe={classe} utilisateur={utilisateur}>
      <EntetePage titre={t("titre")} />
      <Carte marge={44}>
        <RondIcone icone="drapeau" ton="attente" taille={96} />
        <h2 className={css.titre}>{t("aucun")}</h2>
        <Texte taille={18}>{t("choisissez")}</Texte>
        <Rang>
          <BoutonLien variante="y" grand href={route("PrfDefi")}>
            {t("donner")}
          </BoutonLien>
          <BoutonLien variante="s" grand href={route("PrfBiblio")}>
            {t("bibliotheque")}
          </BoutonLien>
        </Rang>
      </Carte>
      {apres}
    </CoqueEspace>
  );
}
