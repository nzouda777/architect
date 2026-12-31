"use client";

import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { renvoyer } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Lien, Note, Rang, RondIcone, Texte, Titre } from "@/ui";
import css from "../commun.module.css";
import { Souci } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";

export function CptLien({ courriel, renvoye, console }: { courriel: string; renvoye?: boolean; /** Aucun service de courriel : le lien est dans la console du serveur. */ console?: boolean }) {
  const t = useTranslations("cpt.CptLien");
  const message = useMessage();
  const { envoyer, enCours, reponse } = useEnvoi(renvoyer);
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="enveloppe" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t.rich("envoye", { adresse: courriel, courriel: (mots) => <strong>{mots}</strong> })}</Texte>
      {console ? <Note icone="question">{t("console")}</Note> : null}
      {renvoye ? (
        <Note ton="reussite" icone="coche" annonce>
          {t("renvoye")}
        </Note>
      ) : null}
      <Rang>
        <form action={envoyer} className={css.form}>
          <Bouton type="submit" variante="s" enCours={enCours}>
            {t("renvoyer")}
          </Bouton>
        </form>
        <Lien href={route("CptConnexion")}>{t("changer")}</Lien>
      </Rang>
      <Souci>{message(reponse)}</Souci>
      <Note icone="question">{t("rienRecu")}</Note>
    </CarteCentree>
  );
}
