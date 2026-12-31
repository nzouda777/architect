"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { suspendreCompte } from "@/server/actions/suspension";
import { envoyerLienConnexion, ouvrirDossier } from "@/server/actions/administration";
import { Bouton, BoutonLien, Carte, Colonnes, CoqueEspace, EntetePage, Lien, Ligne, Liste, Note, Texte, Titre, TitreDetail } from "@/ui";
import { Geste } from "../Geste/Geste";
import type { PropsCadre } from "../types";
import { Abonnement, type AbonnementFiche } from "./Abonnement";

export interface DonneesFiche {
  id: string;
  nom: string;
  profil: string;
  etat: "invite" | "actif" | "suspendu" | "ferme";
  alerte: string | null;
  compte: { nom: string; valeur: string }[];
  actions: { id: string; titre: string; detail: string | null; date: string }[];
  /** Dernière facture. `null` : aucun paiement. */
  paiement: string | null;
  /** Identifiants seulement : aucun prénom avant l'ouverture d'un dossier. */
  enfants: string[];
  /** Absent dans la maquette. `null` : ni enseignant ni parent, ou un membre de l'équipe. */
  abonnement?: AbonnementFiche | null;
  peut: { lien: boolean; suspendre: boolean };
}
export interface Dossier {
  eleve: string;
  annee: number;
  classes: string[];
  cree: string;
  actif: string | null;
  efface: string | null;
  parties: number;
  accords: Record<"compte" | "tournois" | "partage", boolean | null>;
}

export function AdmFiche({ utilisateur, visibles, ...f }: PropsCadre & DonneesFiche) {
  const t = useTranslations("admin.AdmFiche");
  return (
    <CoqueEspace espace="administration" actif="AdminUsers" utilisateur={utilisateur} visibles={visibles}>
      <EntetePage retour={<Lien href={route("AdminUsers")}>{t("retour")}</Lien>} titre={f.nom} sousTitre={f.profil} />
      {f.etat === "suspendu" || f.etat === "ferme" ? <Note ton="alerte">{t(`etats.${f.etat}`)}</Note> : null}
      {f.alerte ? <Note ton="alerte">{f.alerte}</Note> : null}
      <Colonnes
        large={
          <>
            <Carte>
              <Titre niveau={2}>{t("compte")}</Titre>
              <div>
                {f.compte.map((x, i) => (
                  <Ligne key={x.nom} premiere={i === 0} droite={x.valeur}>
                    {x.nom}
                  </Ligne>
                ))}
              </div>
            </Carte>
            <Carte>
              <Titre niveau={2}>{t("dernieres")}</Titre>
              {f.actions.length ? (
                <div>
                  {f.actions.map((x, i) => (
                    <Ligne key={x.id} premiere={i === 0} droite={x.date}>
                      <TitreDetail titre={x.titre} detail={x.detail} />
                    </Ligne>
                  ))}
                </div>
              ) : (
                <Texte>{t("aucune")}</Texte>
              )}
            </Carte>
          </>
        }
        etroite={
          <>
            <Carte>
              <Titre niveau={2}>{t("actions")}</Titre>
              {f.peut.lien ? <EnvoyerLien compte={f.id} /> : null}
              {f.paiement ? (
                <BoutonLien variante="s" bloc href={route("AdmPaiement", { id: f.paiement })}>
                  {t("paiements")}
                </BoutonLien>
              ) : null}
              <BoutonLien variante="s" bloc href={route("AdmSupport")}>
                {t("ecrire")}
              </BoutonLien>
              {f.peut.suspendre ? (
                <Suspension compte={f.id} suspendu={f.etat === "suspendu"} />
              ) : null}
              <Texte taille={15} gris>
                {t("journal")}
              </Texte>
            </Carte>
            {f.abonnement ? <Abonnement compte={f.id} {...f.abonnement} /> : null}
            {f.enfants.length ? <OuvrirDossier compte={f.id} enfants={f.enfants} /> : null}
          </>
        }
      />
    </CoqueEspace>
  );
}

function EnvoyerLien({ compte }: { compte: string }) {
  const t = useTranslations("admin.AdmFiche");
  return (
    <Geste action={envoyerLienConnexion} champs={{ compte }} chemin={route("AdmFiche", { id: compte })} nom={t("lien")} envoyer={t("envoyer")} motif reussi={(d) => (d.etat === "envoye" ? t("lienEnvoye", { courriel: d.courriel }) : null)} refuse={() => t("lienRefuse")}>
      <Texte>{t("lienDetail")}</Texte>
    </Geste>
  );
}

function Suspension({ compte, suspendu }: { compte: string; suspendu: boolean }) {
  const t = useTranslations("admin.AdmFiche");
  return (
    <Geste
      key={String(suspendu)}
      action={suspendreCompte}
      champs={{ compte, suspendre: suspendu ? "non" : "oui" }}
      chemin={route("AdmFiche", { id: compte })}
      nom={t(suspendu ? "retablir" : "suspendre")}
      variante={suspendu ? "s" : "r"}
      motif
      reussi={(d) => (d.etat === "fait" ? t(suspendu ? "retabli" : "suspendu") : null)}
      refuse={(d) => (d.etat === "fait" ? null : t(`suspensionRefus.${d.etat}`))}
    >
      <Texte>{t(suspendu ? "retabliDetail" : "suspendreDetail")}</Texte>
    </Geste>
  );
}

/** Le motif part dans le corps de la demande, jamais dans l'adresse. Le dossier reste à l'écran jusqu'à ce qu'on le ferme. */
function OuvrirDossier({ compte, enfants }: { compte: string; enfants: string[] }) {
  const t = useTranslations("admin.AdmFiche");
  const [dossier, setDossier] = useState<Dossier | null>(null);
  if (dossier) {
    const lignes = [
      [t("annee"), t("anneeValeur", { annee: dossier.annee })],
      [t("classes"), dossier.classes.join(", ") || t("sansClasse")],
      [t("cree"), dossier.cree],
      [t("activite"), dossier.actif ?? t("jamais")],
      [t("parties"), String(dossier.parties)],
      ...(["compte", "tournois", "partage"] as const).map((p) => [t(`accords.${p}`), t(dossier.accords[p] === null ? "sansReponse" : dossier.accords[p] ? "oui" : "non")]),
      ...(dossier.efface ? [[t("efface"), dossier.efface]] : []),
    ];
    return (
      <Carte>
        <Titre niveau={2}>{dossier.eleve}</Titre>
        <div>
          {lignes.map(([nom, valeur], i) => (
            <Ligne key={nom} premiere={i === 0} droite={valeur}>
              {nom}
            </Ligne>
          ))}
        </div>
        <Bouton variante="s" bloc onClick={() => setDossier(null)}>
          {t("fermer")}
        </Bouton>
      </Carte>
    );
  }
  return (
    <Carte>
      <Titre niveau={2}>{t("dossier")}</Titre>
      <Texte>{t("dossierDetail")}</Texte>
      <Geste
        action={ouvrirDossier}
        champs={{ compte }}
        chemin={route("AdmFiche", { id: compte })}
        nom={t("ouvrir")}
        motif
        reussi={(d) => (d.etat === "ouvert" ? t("ouvert") : null)}
        apres={(d) => {
          if (d.etat === "ouvert") setDossier(d.dossier);
          return true;
        }}
        refuse={() => t("dossierAbsent")}
      >
        <Liste etiquette={t("enfant")} name="enfant">
          {enfants.map((id, i) => (
            <option key={id} value={id}>
              {t("enfantNumero", { numero: i + 1 })}
            </option>
          ))}
        </Liste>
      </Geste>
    </Carte>
  );
}
