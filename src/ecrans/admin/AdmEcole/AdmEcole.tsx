"use client";

import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { envoyerFacture, noterAppel, prolongerLicence } from "@/server/actions/administration";
import { Carte, Colonnes, CoqueEspace, EntetePage, Etiquette, Grille, Lien, Ligne, Statistique, Texte, Titre, TitreDetail, ZoneTexte } from "@/ui";
import { Geste } from "../Geste/Geste";
import type { PropsCadre } from "../types";

const TONS = { fait: "reussite", attente: "attente", refuse: "alerte", rembourse: "neutre" } as const;
export interface DonneesEcole {
  id: string;
  nom: string;
  resume: string;
  enseignants: string;
  fin: { texte: string; attention: boolean; finie: boolean } | null;
  renouvellement: string | null;
  suivi: { id: string; titre: string; detail: string; etat: keyof typeof TONS }[];
  peut: { facturer: boolean; prolonger: boolean; noter: boolean };
}

export function AdmEcole({ utilisateur, visibles, ...e }: PropsCadre & DonneesEcole) {
  const t = useTranslations("admin.AdmEcole");
  const commun = { champs: { ecole: e.id }, chemin: route("AdmEcole", { id: e.id }) };
  return (
    <CoqueEspace espace="administration" actif="AdminEcoles" utilisateur={utilisateur} visibles={visibles}>
      <EntetePage retour={<Lien href={route("AdminEcoles")}>{t("retour")}</Lien>} titre={e.nom} sousTitre={e.resume} />
      <Grille min={190}>
        <Statistique nom={t("enseignants")} valeur={e.enseignants} />
        <Statistique nom={t("fin")} valeur={e.fin?.texte ?? t("aucune")} detail={e.fin?.finie ? t("finie") : undefined} attention={e.fin?.attention} />
        <Statistique nom={t("renouvellement")} valeur={e.renouvellement ?? t("aucun")} />
      </Grille>
      <Colonnes
        large={
          <Carte>
            <Titre niveau={2}>{t("suivi")}</Titre>
            {e.suivi.length ? (
              <div>
                {e.suivi.map((x, i) => (
                  <Ligne key={x.id} premiere={i === 0} droite={<Etiquette ton={TONS[x.etat]}>{t(`etats.${x.etat}`)}</Etiquette>}>
                    <TitreDetail titre={x.titre} detail={x.detail} />
                  </Ligne>
                ))}
              </div>
            ) : (
              <Texte>{t("rien")}</Texte>
            )}
          </Carte>
        }
        etroite={
          e.peut.facturer || e.peut.prolonger || e.peut.noter ? (
            <Carte>
              <Titre niveau={2}>{t("actions")}</Titre>
              {e.peut.facturer ? (
                <Geste {...commun} action={envoyerFacture} nom={t("envoyer")} variante="p" reussi={(d) => (d.etat === "envoyee" ? t("envoyee", { courriel: d.courriel }) : null)} refuse={(d) => t(d.etat === "sans_adresse" ? "sansAdresse" : "sansFacture")}>
                  <Texte>{t("envoyerDetail")}</Texte>
                </Geste>
              ) : null}
              {e.peut.prolonger ? (
                <Geste {...commun} action={prolongerLicence} nom={t("prolonger")} motif reussi={(d) => (d.etat === "prolongee" ? t("prolongee", { date: d.date }) : null)} refuse={() => t("sansLicenceActive")}>
                  <Texte>{t("prolongerDetail")}</Texte>
                </Geste>
              ) : null}
              {e.peut.noter ? (
                <Geste {...commun} action={noterAppel} nom={t("appel")} envoyer={t("enregistrer")} reussi={() => t("note")} erreurs={() => t("resumeFaux")}>
                  <ZoneTexte etiquette={t("resumeAppel")} name="resume" hauteur={110} maxLength={1000} autoComplete="off" required />
                  <Texte taille={15} gris>
                    {t("sansEleve")}
                  </Texte>
                </Geste>
              ) : null}
            </Carte>
          ) : null
        }
      />
    </CoqueEspace>
  );
}
