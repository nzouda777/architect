"use client";

import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { reprendreAccord } from "@/server/actions/cpt";
import { Bouton, BoutonLien, CarteCentree, Rang, RondIcone, Texte, Titre } from "@/ui";
import commun from "../commun.module.css";
import { Souci } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";

/** Sans `prenom` : l'enfant ajouté par son parent est déjà effacé. */
export function CptRefus({ prenom }: { prenom: string | null }) {
  const t = useTranslations("cpt.CptRefus");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(reprendreAccord);
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="bouclier" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{prenom ? t("texte", { prenom }) : t("texteSans")}</Texte>
      {prenom ? (
        <form action={envoyer} className={commun.form}>
          <Bouton type="submit" variante="s" bloc enCours={enCours}>
            {t("reprendre")}
          </Bouton>
        </form>
      ) : null}
      <Souci>{donnees?.etat === "impossible" ? t("impossible") : message(reponse)}</Souci>
      <BoutonLien grand bloc href={route("Accueil")}>
        {t("terminer")}
      </BoutonLien>
    </CarteCentree>
  );
}
