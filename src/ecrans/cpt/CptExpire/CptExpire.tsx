"use client";

import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { renvoyer } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Lien, Rang, RondIcone, Texte, Titre } from "@/ui";
import css from "../commun.module.css";
import { Souci } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";

/** Le nouveau lien part à l'adresse gardée par ce navigateur. S'il ne la connaît pas, la connexion s'ouvre. */
export function CptExpire() {
  const t = useTranslations("cpt.CptExpire");
  const message = useMessage();
  const { envoyer, enCours, reponse } = useEnvoi(renvoyer);
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="horloge" ton="attente" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte")}</Texte>
      <form action={envoyer} className={css.form}>
        <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
          {t("nouveau")}
        </Bouton>
      </form>
      <Souci>{message(reponse)}</Souci>
      <Lien href={route("SitAide")}>{t("aide")}</Lien>
    </CarteCentree>
  );
}
