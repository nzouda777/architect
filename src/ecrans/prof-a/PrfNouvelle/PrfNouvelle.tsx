"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { creerClasse } from "@/server/actions/prof-a";
import { Bouton, Carte, Case, Champ, ChoixSegmente, EntetePage, Formulaire, Lien, Liste, Titre } from "@/ui";
import { usePreparation } from "../Lecon";
import { CoqueProf, type Prof } from "../commun";
import css from "./PrfNouvelle.module.css";

const ANNEES = ["3", "4", "5", "6", "mixte"] as const;
const MATIERES = [
  ["francais", "francais"],
  ["mathematique", "mathematique"],
  ["sciences", "sciences"],
  ["univers_social", "universSocial"],
] as const;
const PROGRAMMES = ["QC", "ON", "NB", "autre"] as const;
type Annee = (typeof ANNEES)[number] | "";

export function PrfNouvelle({ prof, depart = { nom: "", annee: "" } }: { prof: Prof; depart?: { nom: string; annee: Annee } }) {
  const t = useTranslations("prof-a.PrfNouvelle");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(creerClasse);
  const [nom, setNom] = useState(depart.nom);
  // Déjà dit pendant l'inscription : on ne le redemande pas.
  const prepare = usePreparation();
  const [choisie, setAnnee] = useState<Annee | null>(depart.annee || null);
  const annee: Annee = choisie ?? prepare?.niveau ?? "";
  const [matieres, setMatieres] = useState<readonly string[]>(["francais", "mathematique"]);
  const [voulu, setProgramme] = useState<string | null>(null);
  const programme = voulu ?? prepare?.province ?? "QC";
  const champs = reponse?.etat === "invalide" ? reponse.champs : {};
  return (
    <CoqueProf prof={prof} actif="Classe">
      <EntetePage retour={<Lien href={prof.classe ? route("Classe", { id: prof.classe }) : route("PrfAccueil")}>{t("retour")}</Lien>} titre={t("titre")} />
      <Formulaire noValidate onSubmit={soumettre(envoyer)} className={css.etroit}>
        <Carte marge={28}>
          <Champ etiquette={t("nom")} name="nom" autoComplete="off" maxLength={60} required value={nom} onChange={(e) => setNom(e.target.value)} erreur={champs.nom ? t("erreurNom") : undefined} />
          <Titre niveau={3}>{t("annee")}</Titre>
          <ChoixSegmente etiquette={t("annee")} options={ANNEES.map((valeur) => ({ valeur, texte: t("annees", { n: valeur }) }))} valeur={annee} onChange={setAnnee} />
          <input type="hidden" name="annee" value={annee} />
          {champs.annee ? <Souci>{t("erreurAnnee")}</Souci> : null}
          <Titre niveau={3}>{t("matieres")}</Titre>
          {MATIERES.map(([valeur, texte]) => (
            <Case key={valeur} nom={valeur} actif={matieres.includes(valeur)} onChange={(oui) => setMatieres(oui ? [...matieres, valeur] : matieres.filter((m) => m !== valeur))}>
              {t(texte)}
            </Case>
          ))}
          <Liste etiquette={t("programme")} name="programme" value={programme} onChange={(e) => setProgramme(e.target.value)}>
            {PROGRAMMES.map((p) => (
              <option key={p} value={p}>
                {t(p)}
              </option>
            ))}
          </Liste>
          <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
            {t("creer")}
          </Bouton>
          {donnees?.etat === "limite" ? (
            <Souci>
              {t("limite")} <Lien href={route("PrfAbonnement")}>{t("voirOffre")}</Lien>
            </Souci>
          ) : null}
          <Souci>{champs.nom || champs.annee ? null : message(reponse)}</Souci>
        </Carte>
      </Formulaire>
    </CoqueProf>
  );
}
