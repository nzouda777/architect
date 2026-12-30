"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import commun from "@/ecrans/cpt/commun.module.css";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi } from "@/ecrans/cpt/useEnvoi";
import { supprimerMonCompte } from "@/server/actions/sys";
import { Bouton, BoutonLien, CarteCentree, Champ, Note, Rang, RondIcone, Texte, Titre } from "@/ui";

export function EtatSuppr({ abonnement, retour }: { abonnement: boolean; retour: string }) {
  const t = useTranslations("sys.EtatSuppr");
  const [mot, setMot] = useState("");
  const { envoyer, enCours, reponse, donnees } = useEnvoi(supprimerMonCompte);
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="attention" ton="alerte" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte")}</Texte>
      {abonnement ? (
        <Note ton="attente" icone="carteBancaire">
          {t("abonnement")}
        </Note>
      ) : null}
      <form action={envoyer} className={commun.form} noValidate>
        <Champ etiquette={t("champ")} name="mot" autoComplete="off" autoCapitalize="characters" value={mot} onChange={(e) => setMot(e.target.value)} erreur={reponse?.etat === "invalide" ? t("faux") : undefined} />
        <Souci>{donnees?.etat === "equipe" ? t("equipe") : reponse && reponse.etat !== "ok" && reponse.etat !== "invalide" ? t("erreur") : null}</Souci>
        <Bouton type="submit" variante="r" grand bloc enCours={enCours}>
          {t("supprimer")}
        </Bouton>
      </form>
      <BoutonLien grand bloc href={retour}>
        {t("garder")}
      </BoutonLien>
    </CarteCentree>
  );
}
