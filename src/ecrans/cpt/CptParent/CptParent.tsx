"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ajouterMonEnfant } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Champ, Etapes, Liste, Note, Rang, Titre } from "@/ui";
import commun from "../commun.module.css";
import { Souci } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";
import css from "./CptParent.module.css";

/** `annees` et `naissances` : choix des listes, le premier est montré au départ. */
export function CptParent({ prenom: p = "", code: c = "", annees, naissances }: { prenom?: string; code?: string; annees: readonly number[]; naissances: readonly number[] }) {
  const t = useTranslations("cpt.CptParent");
  const message = useMessage();
  const [prenom, setPrenom] = useState(p);
  const [code, setCode] = useState(c);
  const [annee, setAnnee] = useState(String(annees[0]));
  const [naissance, setNaissance] = useState(String(naissances[0]));
  const { envoyer, enCours, reponse, donnees } = useEnvoi(ajouterMonEnfant);
  const champs = reponse?.etat === "invalide" ? reponse.champs : {};
  return (
    <CarteCentree largeur={620}>
      <Etapes etiquette={t("etapes")} etapes={[t("vous"), t("votreEnfant"), t("votreAccord")]} actuelle={1} />
      <Titre>{t("votreEnfant")}</Titre>
      <form action={envoyer} className={commun.form} noValidate>
        <Champ etiquette={t("prenom")} name="prenom" autoComplete="off" maxLength={40} value={prenom} onChange={(e) => setPrenom(e.target.value)} erreur={champs.prenom ? t("prenomFaux") : undefined} />
        <Rang aligner="bas">
          <Liste etiquette={t("annee")} className={css.liste} name="annee" value={annee} onChange={(e) => setAnnee(e.target.value)}>
            {annees.map((a) => (
              <option key={a} value={a}>
                {t("anneeNom", { annee: a })}
              </option>
            ))}
          </Liste>
          <Liste etiquette={t("naissance")} className={css.liste} name="naissance" value={naissance} onChange={(e) => setNaissance(e.target.value)}>
            {naissances.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </Liste>
        </Rang>
        <Champ etiquette={t("code")} name="code" autoComplete="off" autoCapitalize="characters" maxLength={40} value={code} onChange={(e) => setCode(e.target.value)} erreur={donnees?.etat === "code_inconnu" ? t("codeInconnu") : undefined} />
        <Note ton="reussite" icone="bouclier">
          {t("promesse")}
        </Note>
        <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
          {t("continuer")}
        </Bouton>
      </form>
      <Souci>{champs.prenom ? null : message(reponse)}</Souci>
    </CarteCentree>
  );
}
