"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { corrigerTravail } from "@/server/actions/prof-a";
import { Bouton, BoutonLien, Carte, ChoixSegmente, Colonnes, EntetePage, Formulaire, Lien, Note, Texte, Titre, ZoneTexte } from "@/ui";
import { CoqueProf, type Prof } from "../commun";
import { AVIS } from "../contrats";

export type Avis = (typeof AVIS)[number];
export type Travail = {
  id: string;
  titre: string;
  eleve: { nom: string; prenom: string };
  /** Place parmi les travaux qui attendent. Absente : ce travail a déjà sa réponse. */
  place: { n: number; total: number } | null;
  texte: string;
  consigne: string;
  /** Avis de l'IA, seulement s'il existe en base. Il n'est jamais envoyé : l'enseignant écrit son propre mot. */
  suggestion: string | null;
  depart: { idees: Avis | ""; phrases: Avis | ""; mot: string };
  envoyeLe: string | null;
  suivant: string | null;
};

export function PrfCorrection({ prof, travail: w }: { prof: Prof; travail: Travail }) {
  const t = useTranslations("prof-a.PrfCorrection");
  const c = useTranslations("prof-a.commun");
  const message = useMessage();
  const { envoyer, enCours, reponse } = useEnvoi(corrigerTravail);
  const [idees, setIdees] = useState(w.depart.idees);
  const [phrases, setPhrases] = useState(w.depart.phrases);
  const [mot, setMot] = useState(w.depart.mot);
  const [geste, setGeste] = useState<"envoyer" | "nouvelle_version">("envoyer");
  const champs = reponse?.etat === "invalide" ? reponse.champs : {};
  const options = AVIS.map((valeur) => ({ valeur, texte: t(valeur), disabled: w.envoyeLe !== null }));
  const { prenom } = w.eleve;
  return (
    <CoqueProf prof={prof} actif="PrfDefis">
      <EntetePage retour={<Lien href={route("PrfAccueil")}>{c("retourLAccueil")}</Lien>} titre={w.titre} sousTitre={w.place ? t("position", { ...w.place, eleve: w.eleve.nom }) : t("corrige", { eleve: w.eleve.nom })} />
      <Colonnes
        large={
          <Carte>
            <Texte taille={21}>{t("citation", { texte: w.texte })}</Texte>
            {w.consigne ? <Texte taille={16}>{t("consigne", { consigne: w.consigne })}</Texte> : null}
            {w.suggestion ? <Note icone="etincelle">{t("avis", { avis: w.suggestion })}</Note> : null}
          </Carte>
        }
        etroite={
          <Carte>
            <Formulaire noValidate onSubmit={soumettre(envoyer)} className={commun.form}>
              <input type="hidden" name="travail" value={w.id} />
              <input type="hidden" name="idees" value={idees} />
              <input type="hidden" name="phrases" value={phrases} />
              <Titre niveau={3}>{t("idees")}</Titre>
              <ChoixSegmente etiquette={t("idees")} options={options} valeur={idees} onChange={setIdees} />
              <Titre niveau={3}>{t("phrasesTitre")}</Titre>
              <ChoixSegmente etiquette={t("phrases")} options={options} valeur={phrases} onChange={setPhrases} />
              {champs.idees || champs.phrases ? <Souci>{t("erreurAvis")}</Souci> : null}
              <ZoneTexte etiquette={t("votreMot", { prenom })} name="mot" maxLength={1000} readOnly={w.envoyeLe !== null} value={mot} onChange={(e) => setMot(e.target.value)} erreur={champs.mot ? t("erreurMot", { prenom }) : undefined} />
              {w.envoyeLe ? (
                <>
                  <Note ton="reussite">{t("dejaEnvoye", { date: w.envoyeLe })}</Note>
                  {w.suivant ? (
                    <BoutonLien bloc href={route("PrfCorrection", { id: w.suivant })}>
                      {t("suivant")}
                    </BoutonLien>
                  ) : (
                    <Texte>{t("tousLus")}</Texte>
                  )}
                </>
              ) : (
                <>
                  <Bouton type="submit" name="geste" value="envoyer" variante="y" grand bloc enCours={enCours && geste === "envoyer"} disabled={enCours} onClick={() => setGeste("envoyer")}>
                    {t("envoyer")}
                  </Bouton>
                  <Bouton type="submit" name="geste" value="nouvelle_version" variante="s" bloc enCours={enCours && geste === "nouvelle_version"} disabled={enCours} onClick={() => setGeste("nouvelle_version")}>
                    {t("nouvelleVersion")}
                  </Bouton>
                </>
              )}
              <Souci>{champs.idees || champs.phrases || champs.mot ? null : message(reponse)}</Souci>
            </Formulaire>
          </Carte>
        }
      />
    </CoqueProf>
  );
}
