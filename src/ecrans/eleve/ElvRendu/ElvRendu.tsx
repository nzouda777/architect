"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { ameliorerTexte } from "@/server/actions/eleve";
import { Avatar, Bouton, Carte, CoqueEleve, Etiquette, Note, Rang, Texte, Titre, ZoneTexte, type Eleve } from "@/ui";
import commun from "../commun.module.css";
import { Entete } from "../Entete";
import { TEXTE_MAX } from "../limites";
import css from "./ElvRendu.module.css";

export const AVIS = ["tres_bien", "bien", "a_revoir"] as const;
export type Avis = (typeof AVIS)[number];
const TONS = { tres_bien: "reussite", bien: "info", a_revoir: "attente" } as const;

export interface DonneesRendu {
  eleve: Eleve;
  id: string;
  titre: string;
  /** « lundi », « hier », « le 18 décembre ». */
  quand: string;
  texte: string;
  /** L'enseignant de la classe, s'il y en a encore un. */
  de: string | null;
  /** `avant` : la réponse porte sur le texte précédent. */
  reponse: { initiales: string; message: string; idees: Avis | null; phrases: Avis | null; avant?: boolean } | null;
  /** Dernière version, déjà lue par l'enseignant. */
  ameliorable: boolean;
}

export function ElvRendu({ eleve, id, titre, quand, texte, de, reponse, ameliorable }: DonneesRendu) {
  const t = useTranslations("eleve.ElvRendu");
  const message = useMessage();
  const { envoyer, enCours, reponse: retour, donnees } = useEnvoi(ameliorerTexte);
  const [nouveau, setNouveau] = useState<string | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  const ouvert = nouveau !== null;
  useEffect(() => {
    if (ouvert) zone.current?.querySelector("textarea")?.focus();
  }, [ouvert]);
  const erreur = donnees?.etat === "pareil" ? t("pareil") : donnees?.etat === "deja" ? t("deja") : retour?.etat === "invalide" ? t("vide") : message(retour);
  return (
    <CoqueEleve actif="ElvClasses" eleve={eleve}>
      <Entete titre={titre}>{t("rendu", { quand })}</Entete>
      <div className={commun.colonnes}>
        <Carte className={css.moitie}>
          <Titre niveau={3}>{t("tonTexte")}</Titre>
          {ouvert ? (
            <form action={envoyer} className={commun.form}>
              <input type="hidden" name="travail" value={id} />
              <div ref={zone}>
                <ZoneTexte etiquette={t("nouveau")} name="texte" hauteur={150} rows={9} maxLength={TEXTE_MAX} value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
              </div>
              <Souci>{erreur}</Souci>
              <Rang>
                <Bouton type="submit" variante="y" grand enCours={enCours}>
                  {t("envoyer")}
                </Bouton>
                <Bouton variante="s" grand onClick={() => setNouveau(null)} disabled={enCours}>
                  {t("annuler")}
                </Bouton>
              </Rang>
            </form>
          ) : (
            <Texte taille={20} className={css.libre}>
              {t("citation", { texte })}
            </Texte>
          )}
        </Carte>
        <Carte className={css.moitie}>
          {reponse ? (
            <>
              <Rang>
                <Avatar initiales={reponse.initiales} taille={52} />
                <Titre niveau={3}>{de ? t("repondu", { de }) : t("reponduSansNom")}</Titre>
              </Rang>
              {reponse.message ? (
                <Texte taille={19} className={css.libre} data-lire="">
                  {reponse.message}
                </Texte>
              ) : null}
              {reponse.idees || reponse.phrases ? (
                <Rang>
                  {reponse.idees ? <Etiquette ton={TONS[reponse.idees]}>{t("idees", { avis: t(`avis.${reponse.idees}`) })}</Etiquette> : null}
                  {reponse.phrases ? <Etiquette ton={TONS[reponse.phrases]}>{t("phrases", { avis: t(`avis.${reponse.phrases}`) })}</Etiquette> : null}
                </Rang>
              ) : null}
              {reponse.avant ? <Note>{t("avant")}</Note> : null}
              {ameliorable && !ouvert ? (
                <form action={() => setNouveau(texte)} className={commun.form}>
                  <Bouton type="submit" variante="y" grand>
                    {t("ameliorer")}
                  </Bouton>
                </form>
              ) : null}
            </>
          ) : (
            <>
              <Titre niveau={3}>{t("attente")}</Titre>
              <Texte taille={19}>{de ? t("attenteDetail", { de }) : t("attenteSansNom")}</Texte>
            </>
          )}
        </Carte>
      </div>
    </CoqueEleve>
  );
}
