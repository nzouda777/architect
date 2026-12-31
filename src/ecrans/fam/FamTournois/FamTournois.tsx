"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { contesterScore } from "@/server/actions/tournoi";
import { Bouton, Carte, CoqueEspace, EntetePage, Formulaire, Lien, Note, Texte, Titre, ZoneTexte } from "@/ui";
import type { CadreFamille } from "../types";

export interface TournoiEnfant {
  id: string;
  nom: string;
  pseudo: string;
  fini: boolean;
  refuse: boolean;
  demande: "ouverte" | "acceptee" | "refusee" | null;
  /** Dernier jour pour contester. */
  contester: string | null;
}
export interface DonneesTournois extends Required<CadreFamille> {
  tournois: TournoiEnfant[];
}

/** Sans maquette : les tournois d'un enfant, et la contestation d'un score refusé. */
export function FamTournois({ utilisateur, enfant, tournois }: DonneesTournois) {
  const t = useTranslations("fam.FamTournois");
  return (
    <CoqueEspace espace="famille" actif="FamDonnees" enfant={enfant} utilisateur={utilisateur}>
      <EntetePage retour={<Lien href={route("FamDonnees", { id: enfant.id })}>{t("retour")}</Lien>} titre={t("titre", { prenom: enfant.prenom })} sousTitre={t("sousTitre")} />
      {tournois.length ? null : (
        <Carte>
          <Texte>{t("vide")}</Texte>
        </Carte>
      )}
      {tournois.map((x) => (
        <Carte key={x.id}>
          <Titre niveau={2}>{x.nom}</Titre>
          <Texte taille={16}>{t(x.fini ? "joueFini" : "joue", { pseudo: x.pseudo })}</Texte>
          {x.refuse ? <Refus {...x} /> : null}
        </Carte>
      ))}
    </CoqueEspace>
  );
}

function Refus({ id, demande, contester }: TournoiEnfant) {
  const t = useTranslations("fam.FamTournois");
  const message = useMessage();
  const router = useRouter();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(contesterScore);
  const envoyee = donnees?.etat === "envoyee";
  useEffect(() => {
    if (envoyee) router.refresh();
  }, [envoyee, router]);
  return (
    <>
      <Note ton="attente">{t("refus")}</Note>
      {demande || envoyee ? (
        <Note ton="reussite" annonce>
          {t(`demande.${demande ?? "ouverte"}`)}
        </Note>
      ) : contester ? (
        <Formulaire onSubmit={soumettre(envoyer)} className={commun.form} noValidate>
          <input type="hidden" name="inscription" value={id} />
          <ZoneTexte etiquette={t("motif")} name="motif" maxLength={1000} erreur={reponse?.etat === "invalide" ? t("motifCourt") : undefined} />
          <Texte taille={16} gris>
            {t("delai", { date: contester })}
          </Texte>
          <Bouton type="submit" enCours={enCours}>
            {t("envoyer")}
          </Bouton>
          <Souci>{donnees?.etat === "tard" || donnees?.etat === "deja" ? t(donnees.etat) : reponse?.etat === "invalide" ? null : message(reponse)}</Souci>
        </Formulaire>
      ) : (
        <Texte taille={16}>{t("tard")}</Texte>
      )}
    </>
  );
}
