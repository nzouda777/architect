"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { duree } from "@/i18n/duree";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { ajouterMinutes, reglerTemps } from "@/server/actions/fam";
import { Bouton, BoutonLien, Carte, ChoixSegmente, Colonnes, CoqueEspace, EntetePage, Formulaire, Liste, Note, Rang, Texte, Titre } from "@/ui";
import commun from "@/ecrans/cpt/commun.module.css";
import type { CadreFamille } from "../types";
import { DUREES_ECOLE, DUREES_FIN, HEURES_APRES, HEURES_AVANT, SANS_LIMITE, type Reglages } from "./choix";
import css from "./FamTemps.module.css";

export interface DonneesTemps extends Required<CadreFamille> {
  reglages: Reglages;
  /** Aucun réglage enregistré : l'écran propose, mais rien n'est encore appliqué. */
  nouveau?: boolean;
}

/** « 19:30 » : « 19 h 30 ». */
const heure = (h: string) => `${Number(h.slice(0, 2))} h${h.endsWith("00") ? "" : ` ${h.slice(3)}`}`;

/** « Voir l'écran » : ElvPause, dans l'espace du parent et pour cet enfant. */
export const ecranPause = (id: string) => `${route("FamTemps", { id })}/ecran`;

export function FamTemps({ utilisateur, enfant, reglages, nouveau }: DonneesTemps) {
  const t = useTranslations("fam.FamTemps");
  const message = useMessage();
  const [r, setR] = useState(reglages);
  const temps = useEnvoi(reglerTemps);
  const plus = useEnvoi(ajouterMinutes);
  return (
    <CoqueEspace espace="famille" actif="FamTemps" enfant={enfant} utilisateur={utilisateur}>
      <EntetePage titre={t("titre", { prenom: enfant.prenom })} sousTitre={t("texte")} />
      <Colonnes
        large={
          <Carte>
            <Formulaire onSubmit={soumettre(temps.envoyer)} className={commun.form}>
              <input type="hidden" name="eleve" value={enfant.id} />
              <input type="hidden" name="ecole" value={r.ecole} />
              <input type="hidden" name="fin" value={r.fin} />
              {nouveau && !temps.donnees ? <Note icone="horloge">{t("nouveau")}</Note> : null}
              <Titre niveau={2}>{t("parJour")}</Titre>
              <ChoixSegmente etiquette={t("ecole")} options={DUREES_ECOLE.map((d) => ({ valeur: d, texte: duree(Number(d)) }))} valeur={r.ecole} onChange={(ecole) => setR((x) => ({ ...x, ecole }))} />
              <Titre niveau={2}>{t("fin")}</Titre>
              <ChoixSegmente etiquette={t("fin")} options={DUREES_FIN.map((d) => ({ valeur: d, texte: d === SANS_LIMITE ? t("sansLimite") : duree(Number(d)) }))} valeur={r.fin} onChange={(fin) => setR((x) => ({ ...x, fin }))} />
              <Rang>
                <Liste etiquette={t("avant")} className={css.heure} name="avant" value={r.avant} onChange={(e) => setR((x) => ({ ...x, avant: e.target.value as Reglages["avant"] }))}>
                  {HEURES_AVANT.map((h) => (
                    <option key={h} value={h}>
                      {heure(h)}
                    </option>
                  ))}
                </Liste>
                <Liste etiquette={t("apres")} className={css.heure} name="apres" value={r.apres} onChange={(e) => setR((x) => ({ ...x, apres: e.target.value as Reglages["apres"] }))}>
                  {HEURES_APRES.map((h) => (
                    <option key={h} value={h}>
                      {heure(h)}
                    </option>
                  ))}
                </Liste>
              </Rang>
              <Bouton type="submit" grand enCours={temps.enCours}>
                {t("enregistrer")}
              </Bouton>
              {temps.donnees ? (
                <Note ton="reussite" icone="coche" annonce>
                  {t("enregistre")}
                </Note>
              ) : null}
              <Souci>{message(temps.reponse)}</Souci>
            </Formulaire>
          </Carte>
        }
        etroite={
          <Carte fond="lac">
            <Titre niveau={2}>{t("verra", { prenom: enfant.prenom })}</Titre>
            <Texte taille={19}>{t("dormir")}</Texte>
            <BoutonLien variante="s" href={ecranPause(enfant.id)}>
              {t("voir")}
            </BoutonLien>
            <Titre niveau={3}>{t("aujourdhui")}</Titre>
            <form action={plus.envoyer} className={commun.form}>
              <input type="hidden" name="eleve" value={enfant.id} />
              <Bouton type="submit" variante="s" bloc enCours={plus.enCours}>
                {t("ajouter")}
              </Bouton>
            </form>
            {plus.donnees ? (
              <Note ton={plus.donnees.etat === "ajoute" ? "reussite" : "attente"} icone={plus.donnees.etat === "ajoute" ? "coche" : "horloge"} annonce>
                {plus.donnees.etat === "ajoute" ? t("ajoutees", { minutes: plus.donnees.minutes }) : t("maximum")}
              </Note>
            ) : null}
            <Souci>{message(plus.reponse)}</Souci>
          </Carte>
        }
      />
    </CoqueEspace>
  );
}
