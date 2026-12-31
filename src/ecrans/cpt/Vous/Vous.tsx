"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { inscrire } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Champ, Etapes, Lien, Note, Titre } from "@/ui";
import css from "../commun.module.css";
import { Piege, Souci } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";

/** Écran sans maquette : première étape de CptParent (« Vous »), et inscription d'un enseignant en attendant l'écran Inscription. */
export function Vous({ espace, ouvert = true }: { espace: "famille" | "enseignant"; ouvert?: boolean }) {
  const t = useTranslations("cpt.Vous");
  const tp = useTranslations("cpt.CptParent");
  const te = useTranslations("cpt.commun.erreurs");
  const message = useMessage();
  const [nom, setNom] = useState("");
  const [courriel, setCourriel] = useState("");
  const { envoyer, enCours, reponse, donnees } = useEnvoi(inscrire);
  const champs = reponse?.etat === "invalide" ? reponse.champs : {};
  const adresseFausse = donnees?.etat === "invalide" || Boolean(champs.courriel);
  return (
    <CarteCentree largeur={620}>
      {espace === "famille" ? <Etapes etiquette={tp("etapes")} etapes={[tp("vous"), tp("votreEnfant"), tp("votreAccord")]} actuelle={0} /> : null}
      <Titre>{t(espace === "famille" ? "titreParent" : "titreEnseignant")}</Titre>
      {ouvert ? null : <Souci>{te("creation_fermee")}</Souci>}
      {ouvert ? <form action={envoyer} className={css.form} noValidate>
        <input type="hidden" name="espace" value={espace} />
        <Piege />
        <Champ etiquette={t("nom")} name="nom" autoComplete="name" maxLength={120} value={nom} onChange={(e) => setNom(e.target.value)} erreur={champs.nom ? te("nom") : undefined} />
        <Champ etiquette={t("courriel")} type="email" name="courriel" autoComplete="email" value={courriel} onChange={(e) => setCourriel(e.target.value)} erreur={adresseFausse ? te("courriel") : undefined} />
        <Note ton="reussite" icone="bouclier">
          {t("note")}
        </Note>
        <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
          {t("continuer")}
        </Bouton>
      </form> : null}
      <Souci>{reponse?.etat === "invalide" || adresseFausse ? null : message(reponse)}</Souci>
      <Lien href={route("CptConnexion")}>{t("dejaCompte")}</Lien>
    </CarteCentree>
  );
}
