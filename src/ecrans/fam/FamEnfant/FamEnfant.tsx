"use client";

import { useTranslations } from "next-intl";
import { startTransition, useState, type FormEvent } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import { ajouterUnEnfant, corrigerEnfant } from "@/server/actions/fam";
import { Bouton, Carte, Champ, CoqueEspace, EntetePage, Lien, Liste, Note } from "@/ui";
import type { CadreFamille } from "../types";
import css from "./FamEnfant.module.css";

export interface DonneesEnfant extends CadreFamille {
  annees: readonly number[];
  places: { prises: number; total: number };
  depart?: { prenom: string; annee?: number };
  /** Corriger un enfant déjà là, au lieu d'en ajouter un. */
  corriger?: { id: string; prenom: string; initiale: string; annee: number };
}

export function FamEnfant({ utilisateur, enfant, annees, places, depart, corriger }: DonneesEnfant) {
  const t = useTranslations("fam.FamEnfant");
  const annee = useTranslations("fam");
  const message = useMessage();
  const [s, setS] = useState({ prenom: corriger?.prenom ?? depart?.prenom ?? "", initiale: corriger?.initiale ?? "", annee: String(corriger?.annee ?? depart?.annee ?? annees[0]), code: "" });
  const { envoyer, enCours, reponse, donnees } = useEnvoi<{ etat: string }>(corriger ? corrigerEnfant : ajouterUnEnfant);
  const champs = reponse?.etat === "invalide" ? reponse.champs : {};
  const ecrire = (champ: keyof typeof s) => (e: { target: { value: string } }) => setS((x) => ({ ...x, [champ]: e.target.value }));
  const soumettre = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    startTransition(() => envoyer(d));
  };
  const faux = Boolean(champs.prenom || champs.initiale);
  return (
    <CoqueEspace espace="famille" actif={corriger ? "FamDonnees" : "FamAccueil"} enfant={enfant} utilisateur={utilisateur}>
      <EntetePage
        retour={corriger ? <Lien href={route("FamDonnees", { id: corriger.id })}>{t("corrigerRetour")}</Lien> : <Lien href={route("FamAccueil")}>{t("retour")}</Lien>}
        titre={t(corriger ? "corrigerTitre" : "titre")}
      />
      <div className={css.largeur}>
        <Carte marge={28}>
          <form onSubmit={soumettre} className={commun.form} noValidate>
            {corriger ? <input type="hidden" name="eleve" value={corriger.id} /> : null}
            <Champ etiquette={t("prenom")} name="prenom" autoComplete="off" maxLength={40} value={s.prenom} onChange={ecrire("prenom")} erreur={champs.prenom ? t("prenomFaux") : undefined} />
            {corriger ? <Champ etiquette={t("initiale")} name="initiale" autoComplete="off" maxLength={4} value={s.initiale} onChange={ecrire("initiale")} erreur={champs.initiale ? t("initialeFausse") : undefined} /> : null}
            <Liste etiquette={t("annee")} name="annee" value={s.annee} onChange={ecrire("annee")}>
              {annees.map((a) => (
                <option key={a} value={a}>
                  {annee("annee", { annee: a })}
                </option>
              ))}
            </Liste>
            {corriger ? null : <Champ etiquette={t("code")} name="code" autoComplete="off" autoCapitalize="characters" maxLength={40} value={s.code} onChange={ecrire("code")} erreur={donnees?.etat === "code_inconnu" ? t("codeInconnu") : undefined} />}
            <Note icone={corriger ? "bouclier" : "groupe"}>{corriger ? t("note") : t("places", { prises: places.prises, total: places.total })}</Note>
            <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
              {t(corriger ? "enregistrer" : "continuer")}
            </Bouton>
            <Souci>{donnees?.etat === "complet" ? t("complet", { total: places.total }) : faux ? null : message(reponse)}</Souci>
          </form>
        </Carte>
      </div>
    </CoqueEspace>
  );
}
