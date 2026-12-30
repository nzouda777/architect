"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { accepter } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Champ, Lien, Texte, Titre } from "@/ui";
import commun from "../commun.module.css";
import { Souci } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";
import css from "./CptInvitation.module.css";

export interface PropsInvitation {
  genre: "enseignant" | "direction" | "parent" | "equipe";
  ecole: string | null;
  invitePar: string | null;
  courriel: string;
  eleve?: string | null;
  nom?: string;
}

export function CptInvitation({ genre, ecole, invitePar, courriel, eleve, nom: depart = "" }: PropsInvitation) {
  const t = useTranslations("cpt.CptInvitation");
  const tc = useTranslations("cpt.commun.erreurs");
  const message = useMessage();
  const [nom, setNom] = useState(depart);
  const { envoyer, enCours, reponse, donnees } = useEnvoi(accepter);
  const deEcole = genre === "enseignant" || genre === "direction";
  const texte = { enseignant: "texte", direction: "texteDirection", parent: "texteParent", equipe: "texteEquipe" } as const;
  return (
    <CarteCentree>
      {ecole ? <p className={css.ecole}>{ecole}</p> : null}
      <Titre>{invitePar ? t("titre", { nom: invitePar }) : t("titreSans")}</Titre>
      <Texte taille={18}>{t(texte[genre], { prenom: eleve ?? "" })}</Texte>
      <form action={envoyer} className={commun.form} noValidate>
        <Champ etiquette={t("nom")} name="nom" autoComplete="name" maxLength={120} value={nom} onChange={(e) => setNom(e.target.value)} erreur={reponse?.etat === "invalide" ? tc("nom") : undefined} />
        {/* L'invitation vaut pour cette adresse seulement : le champ se lit, il ne se change pas. */}
        <Champ etiquette={t(deEcole ? "courrielEcole" : "courriel")} type="email" value={courriel} readOnly />
        <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
          {t("accepter")}
        </Bouton>
      </form>
      <Souci>{donnees?.etat === "autre_compte" ? t("autreCompte") : donnees?.etat === "morte" ? t("morteTexte") : reponse?.etat === "invalide" ? null : message(reponse)}</Souci>
      <Lien href={route("Contact")}>{t(deEcole ? "pasMoi" : "pasPourMoi")}</Lien>
    </CarteCentree>
  );
}
