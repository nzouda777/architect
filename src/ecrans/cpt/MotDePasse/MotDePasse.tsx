"use client";

import { useTranslations } from "next-intl";
import { changerMotDePasse } from "@/server/actions/cpt";
import { Bouton, BoutonLien, CarteCentree, Champ, Note, Texte, Titre } from "@/ui";
import commun from "../commun.module.css";
import { useEnvoi, useMessage } from "../useEnvoi";

/** Écran sans maquette : créer ou changer son mot de passe, une fois entré. */
export function MotDePasse() {
  const t = useTranslations("cpt.MotDePasse");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(changerMotDePasse);
  const fait = donnees?.etat === "change";
  return (
    <CarteCentree largeur={640}>
      <Titre>{t("titre")}</Titre>
      {fait ? (
        <>
          <Note ton="reussite" annonce>
            {t("fait")}
          </Note>
          <BoutonLien variante="y" grand bloc href="/connexion/espace">
            {t("suite")}
          </BoutonLien>
        </>
      ) : (
        <>
          <Texte taille={18}>{t("texte")}</Texte>
          <form action={envoyer} className={commun.form} noValidate>
            <Champ etiquette={t("champ")} type="password" name="motDePasse" autoComplete="new-password" maxLength={100} erreur={donnees?.etat === "devinable" ? t("devinable") : reponse?.etat === "invalide" ? t("court") : (message(reponse) ?? undefined)} />
            <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
              {t("enregistrer")}
            </Bouton>
          </form>
        </>
      )}
    </CarteCentree>
  );
}
