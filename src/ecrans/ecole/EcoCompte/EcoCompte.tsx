"use client";

import { useTranslations } from "next-intl";
import { startTransition, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { ChangerCourriel } from "@/ecrans/cpt/Courriel/ChangerCourriel";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { quitter } from "@/server/actions/cpt";
import { modifierEcole } from "@/server/actions/ecole";
import { Bouton, Carte, Champ, CoqueEspace, EntetePage, Formulaire, Liste, Note, Rang } from "@/ui";
import type { CadreEcole } from "../types";
import css from "./EcoCompte.module.css";

const ANNEES = ["aout_juin", "septembre_juin"] as const;
export interface DonneesCompteEcole extends CadreEcole {
  ecole: { nom: string; adresse: string; courriel: string; annee: (typeof ANNEES)[number] };
  /** Code que les enseignants saisissent pour rejoindre l'école. */
  code?: string | null;
  /** Vraie route : le courriel de connexion de la personne. */
  connexion?: string;
}

export function EcoCompte({ utilisateur, ecole, code, connexion }: DonneesCompteEcole) {
  const t = useTranslations("ecole.EcoCompte");
  const message = useMessage();
  const [s, setS] = useState(ecole);
  const { envoyer, enCours, reponse, donnees } = useEnvoi(modifierEcole);
  const sortie = useEnvoi(quitter);
  const champs = reponse?.etat === "invalide" ? reponse.champs : {};
  const ecrire = (c: keyof typeof s) => (e: { target: { value: string } }) => setS((x) => ({ ...x, [c]: e.target.value }));
  return (
    <CoqueEspace espace="ecole" utilisateur={utilisateur}>
      <EntetePage titre={t("titre")} />
      <div className={css.largeur}>
        <Carte marge={28}>
          <Formulaire onSubmit={soumettre(envoyer)} className={commun.form} noValidate>
            <Champ etiquette={t("nom")} name="nom" autoComplete="organization" maxLength={160} value={s.nom} onChange={ecrire("nom")} erreur={champs.nom ? t("nomFaux") : undefined} />
            <Champ etiquette={t("adresse")} name="adresse" autoComplete="street-address" maxLength={300} value={s.adresse} onChange={ecrire("adresse")} erreur={champs.adresse ? t("adresseFausse") : undefined} />
            <Champ etiquette={t("courriel")} type="email" name="courriel" autoComplete="email" maxLength={254} value={s.courriel} onChange={ecrire("courriel")} erreur={champs.courriel ? t("courrielFaux") : undefined} />
            <Liste etiquette={t("annee")} name="annee" value={s.annee} onChange={ecrire("annee")}>
              {ANNEES.map((a) => (
                <option key={a} value={a}>
                  {t(a)}
                </option>
              ))}
            </Liste>
            {code ? <Note icone="ecole">{t.rich("code", { code, b: (x) => <strong>{x}</strong> })}</Note> : null}
            <Rang>
              <Bouton type="submit" enCours={enCours}>
                {t("enregistrer")}
              </Bouton>
              <Bouton variante="s" onClick={() => startTransition(() => sortie.envoyer(new FormData()))} enCours={sortie.enCours}>
                {t("quitter")}
              </Bouton>
            </Rang>
            {donnees ? (
              <Note ton="reussite" icone="coche" annonce>
                {t("enregistre")}
              </Note>
            ) : null}
            <Souci>{Object.keys(champs).length ? null : (message(reponse) ?? message(sortie.reponse))}</Souci>
          </Formulaire>
        </Carte>
        {connexion ? <ChangerCourriel espace="ecole" courriel={connexion} /> : null}
      </div>
    </CoqueEspace>
  );
}
