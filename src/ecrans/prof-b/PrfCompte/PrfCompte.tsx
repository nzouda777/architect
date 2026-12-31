"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import form from "@/ecrans/cpt/commun.module.css";
import { FormAction } from "@/ecrans/cpt/FormAction";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { modifierAvis, modifierProfil, quitterPartout } from "@/server/actions/prof-b";
import { Bouton, BoutonLien, Carte, Champ, Colonnes, EntetePage, Etiquette, Formulaire, Interrupteur, Lien, Ligne, Liste, Note, Texte, Titre } from "@/ui";
import { AVIS } from "../avis";

export type Avis = Record<(typeof AVIS)[number], boolean>;
export type OffreVue =
  | { genre: "mois" | "an"; montant: string; date: string }
  | { genre: "fin" | "offert"; date: string }
  | { genre: "echec" | "ecole" }
  | { genre: "gratuite"; jeux: number; exports: number };
export type CompteVue = {
  nom: string;
  courriel: string;
  langue: "fr-CA" | "en-CA";
  avis: Avis;
  offre: OffreVue;
  /** Vraie route : jeux créés avec l'IA pendant la période. */
  utilise?: { jeux: number; max: number };
  drive: boolean;
  canva: boolean;
  /** Relier une application est possible aujourd'hui. */
  peutRelier: boolean;
  appareils: number;
};

export function PrfCompte({ prof, vue: v }: { prof: Prof; vue: CompteVue }) {
  const t = useTranslations("prof-b.PrfCompte");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(modifierProfil);
  const [nom, setNom] = useState(v.nom);
  const [courriel, setCourriel] = useState(v.courriel);
  const [langue, setLangue] = useState(v.langue);
  const champs = reponse?.etat === "invalide" ? reponse.champs : {};
  const refus = donnees?.etat === "refus" ? donnees.raison : null;
  const courrielFaux = refus ? t(refus === "invalide" ? "courrielFaux" : refus) : champs.courriel ? t("courrielFaux") : undefined;
  const o = v.offre;
  return (
    <CoqueProf prof={prof}>
      <EntetePage titre={t("titre")} />
      <Colonnes
        large={
          <>
            <Carte>
              <Titre niveau={2}>{t("profil")}</Titre>
              <Formulaire noValidate onSubmit={soumettre(envoyer)} className={form.form}>
                <Champ etiquette={t("nom")} name="nom" autoComplete="off" maxLength={60} value={nom} onChange={(e) => setNom(e.target.value)} erreur={champs.nom ? t("nomFaux") : undefined} />
                <Champ etiquette={t("courriel")} name="courriel" type="email" autoComplete="email" maxLength={254} value={courriel} onChange={(e) => setCourriel(e.target.value)} erreur={courrielFaux} />
                <Liste etiquette={t("langue")} name="langue" value={langue} onChange={(e) => setLangue(e.target.value as typeof langue)}>
                  <option value="fr-CA">Français</option>
                  <option value="en-CA" lang="en">
                    English
                  </option>
                </Liste>
                <Bouton type="submit" enCours={enCours}>
                  {t("enregistrer")}
                </Bouton>
                {donnees?.etat === "enregistre" ? (
                  <Note ton="reussite" icone="coche" annonce>
                    {t(donnees.langue === "en-CA" ? "anglais" : "enregistre")}
                  </Note>
                ) : donnees?.etat === "confirmer" ? (
                  <Note icone="enveloppe" annonce>
                    {t("confirmer", { adresse: donnees.adresse })}
                  </Note>
                ) : null}
                <Souci>{champs.nom || champs.courriel ? null : message(reponse)}</Souci>
              </Formulaire>
            </Carte>
            <AvisParCourriel depart={v.avis} />
          </>
        }
        etroite={
          <>
            <Carte>
              <Titre niveau={2}>{t("offre")}</Titre>
              <Texte taille={16}>
                {o.genre === "mois" ? t("offreMois", o) : o.genre === "an" ? t("offreAn", o) : o.genre === "fin" ? t("offreFin", o) : o.genre === "offert" ? t("offreOffert", o) : o.genre === "echec" ? t("offreEchec") : o.genre === "ecole" ? t("offreEcole") : t("offreGratuite", o)}
              </Texte>
              {v.utilise ? <Texte taille={15}>{t("utilise", { jeux: v.utilise.jeux, jeuxMax: v.utilise.max })}</Texte> : null}
              {o.genre === "ecole" ? null : (
                <BoutonLien variante="s" bloc href={route(o.genre === "gratuite" ? "ProPaiement" : "PrfAbonnement")}>
                  {t(o.genre === "gratuite" ? "voirPro" : o.genre === "offert" ? "voir" : "gerer")}
                </BoutonLien>
              )}
            </Carte>
            <Carte>
              <Titre niveau={2}>{t("reliees")}</Titre>
              <div>
                {(["drive", "canva"] as const).map((x) => (
                  <Ligne key={x} premiere={x === "drive"} droite={v[x] ? <Etiquette ton="reussite">{t("relie")}</Etiquette> : v.peutRelier ? <Bouton variante="s">{t("relier")}</Bouton> : <Etiquette ton="neutre">{t("bientot")}</Etiquette>}>
                    {t(x)}
                  </Ligne>
                ))}
              </div>
            </Carte>
            <Carte>
              <Titre niveau={2}>{t("securite")}</Titre>
              <Texte taille={16}>{t("appareils", { n: v.appareils })}</Texte>
              <BoutonLien variante="s" bloc href={route("CptAppareils", { espace: "enseignant" })}>
                {t("voirAppareils")}
              </BoutonLien>
              <FormAction action={quitterPartout} variante="s" bloc>
                {t("partout")}
              </FormAction>
              <Lien href={route("EtatSuppr")}>{t("supprimer")}</Lien>
            </Carte>
          </>
        }
      />
    </CoqueProf>
  );
}

function AvisParCourriel({ depart }: { depart: Avis }) {
  const t = useTranslations("prof-b.PrfCompte");
  const message = useMessage();
  const [avis, setAvis] = useState(depart);
  const [reponse, setReponse] = useState<Reponse<unknown> | null>(null);
  const [enCours, lancer] = useTransition();
  const changer = (cle: keyof Avis) => (actif: boolean) => {
    const avant = avis;
    setAvis({ ...avis, [cle]: actif });
    lancer(async () => {
      const r = await modifierAvis({ avis: cle, actif });
      if (r.etat !== "ok") setAvis(avant);
      setReponse(r);
    });
  };
  return (
    <Carte ecart={2}>
      <Titre niveau={2}>{t("prevenir")}</Titre>
      {AVIS.map((a) => (
        <Interrupteur key={a} titre={t(a)} actif={avis[a]} onChange={changer(a)} disabled={enCours} />
      ))}
      <Souci>{message(reponse)}</Souci>
    </Carte>
  );
}
