"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { trouverTournoi } from "@/server/actions/tournoi";
import { Bouton, BoutonLien, Carte, ChoixSegmente, CoqueEleve, Etiquette, Ligne, Note, PERSONNAGES, Pile, Portrait, Rang, Texte, Titre, type Eleve } from "@/ui";
import { Entete } from "../Entete";
import { usePret } from "../Espace";
import css from "./ElvTournoi.module.css";

export const PERIODES = ["semaine", "mois", "annee"] as const;
export type Periode = (typeof PERIODES)[number];
/** Un nom de jeu et des points, jamais un prénom. `rang` : `null` quand on ne le montre pas à l'élève. */
export interface LigneClassement {
  rang: number | null;
  pseudo: string;
  points: number;
  moi: boolean;
}
export interface DonneesTournoi {
  eleve: Eleve;
  /** `null` : rien pour cet élève. L'écran est le même sans tournoi, sans accord ou hors de son année. */
  tournoi: {
    id: string;
    nom: string;
    annee: number;
    /** `null` : tournoi de classe sans classement. On montre ce que la classe a gagné ensemble. */
    classements: Record<Periode, LigneClassement[]> | null;
    ensemble: number;
    jouer: string | null;
    finale: { date: string; vers: string; finaliste: boolean } | null;
    pseudo: string;
    refuse: boolean;
    fini: boolean;
    autres: { id: string; nom: string }[];
  } | null;
  /** L'élève porte un titre ce mois-ci. */
  titre?: boolean;
  maquette?: boolean;
}
const PODIUM = [PERSONNAGES.ciel, PERSONNAGES.saumon, PERSONNAGES.menthe];

export function ElvTournoi({ eleve, tournoi: x, titre, maquette }: DonneesTournoi) {
  const t = useTranslations("eleve.ElvTournoi");
  const [periode, setPeriode] = useState<Periode>("semaine");
  if (!x) return <Vide eleve={eleve} />;
  const lignes = x.classements?.[periode] ?? [];
  // De gauche à droite : deuxième, premier, troisième, comme sur un podium.
  const premiers = lignes.filter((l) => l.rang !== null).slice(0, 3);
  const podium = premiers.length === 3 ? [premiers[1]!, premiers[0]!, premiers[2]!] : [];
  const suite = podium.length ? lignes.filter((l) => !podium.includes(l)) : lignes;
  return (
    <CoqueEleve actif="ElvTournoi" eleve={eleve}>
      <Rang repartir="entre">
        <Entete titre={t("titre", { nom: x.nom })}>{t("ligue", { annee: x.annee })}</Entete>
        {x.classements ? <ChoixSegmente ton="nuit" etiquette={t("periode")} options={PERIODES.map((p) => ({ valeur: p, texte: t(`periodes.${p}`) }))} valeur={periode} onChange={setPeriode} /> : null}
      </Rang>
      {x.refuse ? (
        <Note ton="attente" icone="bouclier">
          <strong>{t("refus.titre")}</strong> {t("refus.texte")}
        </Note>
      ) : null}
      <div className={css.colonnes}>
        {!x.classements ? (
          <div className={css.ensemble}>
            <Titre aspect="eleve" niveau={2}>
              {t("ensemble", { nombre: x.ensemble })}
            </Titre>
          </div>
        ) : podium.length ? (
          <ol className={css.podium} aria-label={t("podium")}>
            {podium.map((l, i) => {
              const place = [2, 1, 3][i]!;
              return (
                <li key={l.pseudo} className={css.place}>
                  <Portrait taille={64} personnage={PODIUM[i]!} />
                  <strong>
                    {l.pseudo}
                    {l.moi ? <> ({t("toi")})</> : null}
                  </strong>
                  <div className={css.marche} data-rang={place}>
                    <strong className={css.rang}>{l.rang}</strong>
                    {t("points", { nombre: l.points })}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : null}
        <Carte className={css.liste}>
          {suite.length ? (
            <div>
              {suite.map((l, i) => (
                <Ligne key={l.pseudo} premiere={i === 0} droite={<strong>{t("points", { nombre: l.points })}</strong>}>
                  <strong className={css.nom}>{l.rang === null ? l.pseudo : t("place", { rang: l.rang, pseudo: l.pseudo })}</strong> {l.moi ? <Etiquette ton="attente">{t("toi")}</Etiquette> : null}
                </Ligne>
              ))}
            </div>
          ) : null}
          {x.classements && !lignes.length ? <Texte taille={18}>{t("pasEncore")}</Texte> : null}
          {maquette ? null : <Texte taille={17}>{t("nomDeJeu", { pseudo: x.pseudo })}</Texte>}
          <Texte taille={16} gris>
            {t(x.fini ? "fini" : "regle")}
          </Texte>
          {x.jouer ? (
            <BoutonLien variante="y" grand bloc href={x.jouer}>
              {t("jouer")}
            </BoutonLien>
          ) : null}
        </Carte>
      </div>
      {x.finale ? (
        <Carte fond="creme">
          <Rang repartir="entre">
            <Pile ecart={4} className={css.finale}>
              <Titre niveau={2}>{t("finale", { date: x.finale.date })}</Titre>
              <Texte taille={16}>{t(x.finale.finaliste ? "finaliste" : "finaleRegle")}</Texte>
            </Pile>
            <BoutonLien variante="d" href={x.finale.vers}>
              {t("salle")}
            </BoutonLien>
          </Rang>
        </Carte>
      ) : null}
      {x.autres.length || titre ? (
        <Rang>
          {titre ? (
            <BoutonLien variante="s" href={route("ElvTitre")}>
              {t("monTitre")}
            </BoutonLien>
          ) : null}
          {x.autres.map((a) => (
            <BoutonLien key={a.id} variante="s" href={`${route("ElvTournoi")}?tournoi=${a.id}`}>
              {t("titre", { nom: a.nom })}
            </BoutonLien>
          ))}
        </Rang>
      ) : null}
    </CoqueEleve>
  );
}

/** Le même écran et les mêmes mots pour tous : personne n'apprend ici qui a, ou n'a pas, l'accord d'un parent. */
function Vide({ eleve }: { eleve: Eleve }) {
  const t = useTranslations("eleve.ElvTournoi.vide");
  const message = useMessage();
  const router = useRouter();
  const pret = usePret();
  const [reponse, setReponse] = useState<Reponse<{ etat: "inscrit" | "rien" | "nom" }> | null>(null);
  const [enCours, lancer] = useTransition();
  const etat = reponse?.etat === "ok" ? reponse.donnees.etat : null;
  const chercher = () =>
    lancer(async () => {
      const r = await trouverTournoi().catch((): Reponse<never> => ({ etat: "refuse" }));
      setReponse(r);
      if (r.etat === "ok" && r.donnees.etat === "inscrit") router.refresh();
    });
  return (
    <CoqueEleve actif="ElvTournoi" eleve={eleve}>
      <Entete titre={t("titre")}>{t("sousTitre")}</Entete>
      <Carte marge={28} ecart={18}>
        <Texte taille={19}>{t("texte")}</Texte>
        {etat === "rien" ? <Note annonce>{t("rien")}</Note> : null}
        {etat === "nom" ? <Note annonce>{t("nom")}</Note> : null}
        <Souci>{message(reponse)}</Souci>
        <Rang>
          <BoutonLien variante="y" grand href={route("Monde")}>
            {t("iles")}
          </BoutonLien>
          {etat === "nom" ? (
            <BoutonLien variante="s" grand href={route("ElvBienvenue")}>
              {t("choisirNom")}
            </BoutonLien>
          ) : etat === "rien" ? null : (
            <Bouton variante="s" grand enCours={enCours} disabled={!pret} onClick={chercher}>
              {t("chercher")}
            </Bouton>
          )}
        </Rang>
      </Carte>
    </CoqueEleve>
  );
}
