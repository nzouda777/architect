"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { entrerParMotDePasse } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Champ, Rang, RondIcone, Texte, Titre } from "@/ui";
import css from "../commun.module.css";
import { Piege } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";

/** Écran sans maquette : l'entrée de l'équipe, sans choix de profil. Aucun lien n'y mène depuis le site. */
export function CptEquipe() {
  const t = useTranslations("cpt.CptEquipe");
  const message = useMessage();
  // Gardé après un mot de passe faux.
  const [courriel, setCourriel] = useState("");
  const { envoyer, enCours, reponse, donnees } = useEnvoi(entrerParMotDePasse);
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="bouclier" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte")}</Texte>
      <form action={envoyer} className={css.form} noValidate>
        <input type="hidden" name="espace" value="admin" />
        <Piege />
        <Champ etiquette={t("courriel")} type="email" name="courriel" autoComplete="username" required maxLength={320} value={courriel} onChange={(e) => setCourriel(e.target.value)} />
        <Champ etiquette={t("motDePasse")} type="password" name="motDePasse" autoComplete="current-password" required maxLength={100} erreur={donnees?.etat === "mot_faux" ? t("faux") : (message(reponse) ?? undefined)} />
        <Bouton type="submit" grand bloc enCours={enCours}>
          {t("entrer")}
        </Bouton>
      </form>
    </CarteCentree>
  );
}
