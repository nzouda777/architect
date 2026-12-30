"use client";

import { useTranslations } from "next-intl";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import { demanderCopie } from "@/server/actions/fam";
import { Bouton, BoutonLien, Carte, CoqueEspace, EntetePage, Lien, Pile, Rang, RondIcone, Texte, Titre } from "@/ui";
import type { CadreFamille } from "../types";

export interface DonneesCopie extends Required<CadreFamille> {
  courriel: string;
  copie: { etat: "attente" } | { etat: "prete"; avant: string; fichier: string } | { etat: "aucune" };
}

export function FamCopie({ utilisateur, enfant, courriel, copie }: DonneesCopie) {
  const t = useTranslations("fam.FamCopie");
  const message = useMessage();
  const { envoyer, enCours, reponse } = useEnvoi(demanderCopie);
  const retour = route("FamDonnees", { id: enfant.id });
  const textes = {
    attente: [t("titre"), t("texte", { courriel })],
    prete: [t("prete"), copie.etat === "prete" ? t("preteTexte", { date: copie.avant }) : ""],
    aucune: [t("aucune"), t("aucuneTexte", { courriel })],
  }[copie.etat];
  return (
    <CoqueEspace espace="famille" actif="FamDonnees" enfant={enfant} utilisateur={utilisateur}>
      <EntetePage retour={<Lien href={retour}>{t("retour")}</Lien>} titre={textes[0]} sousTitre={textes[1]} />
      <Carte>
        <Rang>
          <RondIcone icone={copie.etat === "prete" ? "coche" : "horloge"} ton={copie.etat === "prete" ? "reussite" : "lac"} />
          <Pile ecart={4}>
            <Titre niveau={2}>{t("recevrez")}</Titre>
            <Texte taille={16}>{t("contenu")}</Texte>
          </Pile>
        </Rang>
        {copie.etat === "prete" ? (
          <>
            <Texte taille={16}>{t("fichier")}</Texte>
            <BoutonLien variante="y" href={copie.fichier} download>
              {t("telecharger")}
            </BoutonLien>
          </>
        ) : null}
        {copie.etat === "aucune" ? (
          <form action={envoyer} className={commun.form}>
            <input type="hidden" name="eleve" value={enfant.id} />
            <Bouton type="submit" variante="y" enCours={enCours}>
              {t("demander")}
            </Bouton>
            <Souci>{message(reponse)}</Souci>
          </form>
        ) : null}
        <BoutonLien href={retour} variante={copie.etat === "attente" ? "p" : "s"}>
          {t("bouton")}
        </BoutonLien>
      </Carte>
    </CoqueEspace>
  );
}
