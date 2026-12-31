"use client";

import { useTranslations } from "next-intl";
import { verifierMotDePasse } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Champ, Note, Rang, RondIcone, Texte, Titre } from "@/ui";
import commun from "../commun.module.css";
import { useEnvoi, useMessage } from "../useEnvoi";

/** Écran sans maquette : un membre de l'équipe entré par un lien, ou avant un geste grave, tape son mot de passe. */
export function CptConfirmer({ suite, confirmer }: { suite?: string; confirmer?: boolean }) {
  const t = useTranslations("cpt.CptConfirmer");
  const deja = useTranslations("cpt.CptDouble");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(verifierMotDePasse);
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="bouclier" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte")}</Texte>
      {confirmer ? <Note annonce>{deja("confirmer")}</Note> : null}
      <form action={envoyer} className={commun.form} noValidate>
        {suite ? <input type="hidden" name="suite" value={suite} /> : null}
        <Champ etiquette={t("champ")} type="password" name="motDePasse" autoComplete="current-password" maxLength={100} erreur={donnees?.etat === "faux" ? t("faux") : (message(reponse) ?? undefined)} />
        <Bouton type="submit" grand bloc enCours={enCours}>
          {t("ouvrir")}
        </Bouton>
      </form>
    </CarteCentree>
  );
}
