"use client";

import { useTranslations } from "next-intl";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import { relancerAccords } from "@/server/actions/ecole";
import { Bouton, BoutonLien, Carte, Colonnes, CoqueEspace, EntetePage, Grille, Ligne, Note, Statistique, Titre, TitreDetail } from "@/ui";
import type { CadreEcole } from "../types";

export interface DonneesVie extends CadreEcole {
  recus: number;
  attente: number;
  /** Élèves dont personne n'a encore reçu de demande : c'est l'enseignant qui l'envoie. */
  sansDemande: number;
  refus: number;
  /** Parents qu'on peut relancer aujourd'hui. */
  relances: number;
  /** La maquette donne une date au contrat, qui n'est encore qu'un projet. */
  maquette?: boolean;
  liens: { evaluation: string; contrat: string; registre: string };
}

export function EcoDonnees({ utilisateur, recus, attente, sansDemande, refus, relances, liens, maquette }: DonneesVie) {
  const t = useTranslations("ecole.EcoDonnees");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(relancerAccords);
  return (
    <CoqueEspace espace="ecole" actif="EcoDonnees" utilisateur={utilisateur}>
      <EntetePage titre={t("titre")} sousTitre={t("texte")} />
      <Grille min={190}>
        <Statistique nom={t("recus")} valeur={recus} />
        <Statistique nom={t("attente")} valeur={attente} detail={sansDemande ? t("sansDemande", { nombre: sansDemande }) : undefined} />
        <Statistique nom={t("refus")} valeur={refus} detail={t("fiches")} />
      </Grille>
      <Colonnes
        large={
          <Carte>
            <Titre niveau={2}>{t("documents")}</Titre>
            <div>
              {(["evaluation", "contrat"] as const).map((d, i) => (
                <Ligne
                  key={d}
                  premiere={i === 0}
                  droite={
                    <BoutonLien variante="s" href={liens[d]} download aria-label={t("telechargerNom", { nom: t(d) })}>
                      {t("telecharger")}
                    </BoutonLien>
                  }
                >
                  <TitreDetail titre={t(d)} detail={t(maquette && d === "contrat" ? "contratMaquette" : `${d}Detail`)} />
                </Ligne>
              ))}
              <Ligne
                droite={
                  <BoutonLien variante="s" href={route("Legal", { document: "confidentialite" })} aria-label={t("voirNom", { nom: t("fournisseurs") })}>
                    {t("voir")}
                  </BoutonLien>
                }
              >
                <TitreDetail titre={t("fournisseurs")} detail={t("fournisseursDetail")} />
              </Ligne>
            </div>
          </Carte>
        }
        etroite={
          <Carte>
            <Titre niveau={2}>{t("actions")}</Titre>
            {donnees ? (
              <Note ton="reussite" icone="coche" annonce>
                {t("relances", { nombre: donnees.nombre })}
              </Note>
            ) : (
              <form action={envoyer} className={commun.form}>
                <Bouton type="submit" bloc enCours={enCours} disabled={!relances}>
                  {t("relancer", { nombre: relances })}
                </Bouton>
              </form>
            )}
            <Souci>{message(reponse)}</Souci>
            <BoutonLien variante="s" bloc href={liens.registre} download>
              {t("registre")}
            </BoutonLien>
            <BoutonLien variante="r" bloc href={route("Contact")}>
              {t("incident")}
            </BoutonLien>
          </Carte>
        }
      />
    </CoqueEspace>
  );
}
