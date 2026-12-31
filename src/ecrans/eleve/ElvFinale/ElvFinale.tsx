"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { direPrete } from "@/server/actions/tournoi";
import { Bouton, BoutonLien, Carte, CoqueEleve, Icone, Ligne, Note, PERSONNAGES, Portrait, Rang, Texte, Titre, type Eleve } from "@/ui";
import { Entete } from "../Entete";
import { usePret } from "../Espace";
import css from "./ElvFinale.module.css";

export interface DonneesFinale {
  eleve: Eleve;
  mois: string;
  nom: string;
  annee: number;
  /** L'heure écrite, sans chronomètre. La maquette garde le sien. */
  depart: string;
  finalistes: number;
  presents: number;
  /** Absent sur la maquette. */
  reel?: {
    tournoi: string;
    etat: "avant" | "ouverte" | "faite" | "en_cours" | "fermee";
    finaliste: boolean;
    prete: boolean;
    /** Avant l'ouverture : quand relire la page. */
    dansMs: number | null;
    jouer: string;
    heure: string;
  };
}
const VISAGES = [PERSONNAGES.soleil, PERSONNAGES.ciel, PERSONNAGES.saumon, PERSONNAGES.menthe];
const REGLES = ["grille", "essai", "adulte"] as const;
/** `setTimeout` ne va pas plus loin que 24 jours. */
const ATTENTE_MAX = 2_000_000_000;

export function ElvFinale({ eleve, mois, nom, annee, depart, finalistes, presents, reel: r }: DonneesFinale) {
  const t = useTranslations("eleve.ElvFinale");
  const message = useMessage();
  const router = useRouter();
  const pret = usePret();
  const [reponse, setReponse] = useState<Reponse<unknown> | null>(null);
  const [enCours, lancer] = useTransition();
  const attente = r?.dansMs ?? null;
  // La salle s'ouvre toute seule à l'heure : rien ne défile, et personne ne la manque pour une seconde.
  useEffect(() => {
    if (attente === null || attente > ATTENTE_MAX) return;
    const m = setTimeout(() => router.refresh(), attente + 1000);
    return () => clearTimeout(m);
  }, [attente, router]);
  const prete = () =>
    lancer(async () => {
      if (!r) return;
      const x = await direPrete({ tournoi: r.tournoi }).catch((): Reponse<never> => ({ etat: "refuse" }));
      setReponse(x);
      if (x.etat === "ok") router.refresh();
    });
  return (
    <CoqueEleve actif="ElvTournoi" ciel="violet" eleve={eleve}>
      <Rang repartir="entre">
        <Entete titre={t("titre", { mois })}>{t("sousTitre", { nom, annee })}</Entete>
        <strong className={css.depart}>{depart}</strong>
      </Rang>
      <div className={css.colonnes}>
        <Carte className={css.regles}>
          <Titre niveau={2}>{t("regles")}</Titre>
          <div>
            {REGLES.map((x, i) => (
              <Ligne key={x} premiere={i === 0} droite={<Icone nom="coche" taille={22} trait={3} couleur="#1B6B3C" />}>
                {t(`regle.${x}`)}
              </Ligne>
            ))}
          </div>
          <Texte taille={16}>{t("verifie")}</Texte>
        </Carte>
        <Carte className={css.salle}>
          <Titre niveau={2}>{finalistes ? t("presence", { finalistes, presents }) : t("personne")}</Titre>
          {finalistes ? (
            <div className={css.finalistes} aria-hidden="true">
              {Array.from({ length: finalistes }, (_, i) => (
                <span key={i} data-la={i < presents || undefined}>
                  <Portrait taille={64} personnage={VISAGES[i % VISAGES.length]!} />
                </span>
              ))}
            </div>
          ) : null}
          {!r ? (
            <BoutonLien variante="y" grand bloc href={route("JeuMots")}>
              {t("prete")}
            </BoutonLien>
          ) : !r.finaliste ? (
            <Texte taille={17}>{t("visiteur")}</Texte>
          ) : r.etat === "avant" ? (
            r.prete ? (
              <Note ton="reussite" annonce>
                {t("note", { heure: r.heure })}
              </Note>
            ) : (
              <Bouton variante="y" grand bloc enCours={enCours} disabled={!pret} onClick={prete}>
                {t("jeSuisLa")}
              </Bouton>
            )
          ) : r.etat === "ouverte" || r.etat === "en_cours" ? (
            <BoutonLien variante="y" grand bloc href={r.jouer}>
              {t(r.etat === "ouverte" ? "commencer" : "reprendre")}
            </BoutonLien>
          ) : (
            <Note ton="reussite">{t(r.etat)}</Note>
          )}
          <Souci>{message(reponse)}</Souci>
          {r ? (
            <BoutonLien variante="s" bloc href={`${route("ElvTournoi")}?tournoi=${r.tournoi}`}>
              {t("retour")}
            </BoutonLien>
          ) : null}
        </Carte>
      </div>
    </CoqueEleve>
  );
}
