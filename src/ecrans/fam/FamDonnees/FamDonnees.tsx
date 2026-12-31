"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { modifierAccord } from "@/server/actions/cpt";
import { demanderCopie } from "@/server/actions/fam";
import { Bouton, BoutonLien, Carte, Colonnes, CoqueEspace, EntetePage, Interrupteur, Note, Texte, Titre } from "@/ui";
import type { CadreFamille } from "../types";
import css from "./FamDonnees.module.css";

const POINTS = ["compte", "tournois", "partage"] as const;
type Point = (typeof POINTS)[number];
export interface DonneesAccord extends Required<CadreFamille> {
  accords: Record<Point, boolean>;
  derniere: { donne: boolean; date: string; nom: string } | null;
  /** Le texte signé, mot pour mot. */
  exact?: { version: number; textes: Record<Point, string> };
  /** `tournois` : seulement si l'enfant y est inscrit. */
  liens: { corriger: string; supprimer: string; tournois?: string };
}

export function FamDonnees({ utilisateur, enfant, accords, derniere, exact, liens }: DonneesAccord) {
  const t = useTranslations("fam.FamDonnees");
  const message = useMessage();
  const router = useRouter();
  const [etat, setEtat] = useState(accords);
  const [reponse, setReponse] = useState<{ r: Reponse<{ etat: string }>; point: Point; accorde: boolean } | null>(null);
  const [enCours, lancer] = useTransition();
  const copie = useEnvoi(demanderCopie);
  const changer = (point: Point) => (accorde: boolean) => {
    const avant = etat;
    // Sans compte, plus rien n'est permis : le serveur retire les trois points ensemble.
    setEtat(point === "compte" && !accorde ? { compte: false, tournois: false, partage: false } : { ...etat, [point]: accorde });
    lancer(async () => {
      const r = await modifierAccord({ eleve: enfant.id, portee: point, accorde });
      const fait = r.etat === "ok" && r.donnees.etat === "change";
      if (!fait) setEtat(avant);
      setReponse({ r, point, accorde });
      if (fait) router.refresh();
    });
  };
  const fait = reponse?.r.etat === "ok" && reponse.r.donnees.etat === "change";
  return (
    <CoqueEspace espace="famille" actif="FamDonnees" enfant={enfant} utilisateur={utilisateur}>
      <EntetePage titre={t("titre", { prenom: enfant.prenom })} sousTitre={t("texte")} />
      <Colonnes
        large={
          <Carte ecart={4}>
            <Titre niveau={2}>{t("accord")}</Titre>
            <Interrupteur titre={t("compte")} detail={t("compteDetail")} actif={etat.compte} onChange={changer("compte")} disabled={enCours} />
            <Interrupteur titre={t("tournois")} actif={etat.tournois} onChange={changer("tournois")} disabled={enCours} />
            <Interrupteur titre={t("partage")} actif={etat.partage} onChange={changer("partage")} disabled={enCours} />
            <Texte taille={15} gris>
              {derniere ? t(derniere.donne ? "donne" : "retire", { date: derniere.date, nom: derniere.nom }) : t("aucun")}
            </Texte>
            {fait ? (
              <Note ton="reussite" icone="coche" annonce>
                {t(reponse.point === "compte" && !reponse.accorde ? "retireCompte" : "change")}
              </Note>
            ) : null}
            {liens.tournois ? (
              <BoutonLien variante="s" href={liens.tournois}>
                {t("tournoisVoir")}
              </BoutonLien>
            ) : null}
            <Souci>{reponse?.r.etat === "ok" && reponse.r.donnees.etat === "compte_requis" ? t("compteRequis") : message(reponse?.r ?? null)}</Souci>
            {exact ? (
              <details className={css.exact}>
                <summary>{t("exact", { version: exact.version })}</summary>
                <ul>
                  {POINTS.map((p) => (
                    <li key={p}>{exact.textes[p]}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </Carte>
        }
        etroite={
          <>
            <Carte>
              <Titre niveau={2}>{t("donnees")}</Titre>
              <form action={copie.envoyer} className={commun.form}>
                <input type="hidden" name="eleve" value={enfant.id} />
                <Bouton type="submit" variante="s" bloc enCours={copie.enCours}>
                  {t("copie")}
                </Bouton>
                <Souci>{message(copie.reponse)}</Souci>
              </form>
              <BoutonLien variante="s" bloc href={liens.corriger}>
                {t("corriger")}
              </BoutonLien>
              <BoutonLien variante="r" bloc href={liens.supprimer}>
                {t("supprimer")}
              </BoutonLien>
            </Carte>
            <Carte>
              <Titre niveau={2}>{t("probleme")}</Titre>
              <Texte taille={16}>{t("responsable")}</Texte>
              <BoutonLien variante="s" href={route("Contact")}>
                {t("ecrire")}
              </BoutonLien>
            </Carte>
          </>
        }
      />
    </CoqueEspace>
  );
}
