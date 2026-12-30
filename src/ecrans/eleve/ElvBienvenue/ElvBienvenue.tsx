"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { choisirPersonnage } from "@/server/actions/eleve";
import { Bouton, Carte, ChoixSegmente, CoqueEleve, Portrait, Texte, Titre } from "@/ui";
import { CASQUES, COULEURS_CASQUE, dessiner, STYLES, type Avatar } from "../avatar";
import commun from "../commun.module.css";
import { Entete } from "../Entete";
import { usePret } from "../Espace";
import css from "./ElvBienvenue.module.css";

export interface DonneesBienvenue {
  prenom: string;
  /** Il a déjà un personnage : il vient le changer. */
  deja?: boolean;
  avatar: Avatar;
  /** Noms de jeu proposés. L'élève n'en écrit jamais un. */
  pseudos: string[];
  pseudo: string;
}

export function ElvBienvenue({ prenom, deja, avatar, pseudos, pseudo: depart }: DonneesBienvenue) {
  const t = useTranslations("eleve.ElvBienvenue");
  const message = useMessage();
  const pret = usePret();
  const { envoyer, enCours, reponse } = useEnvoi(choisirPersonnage);
  const [{ style, casque }, setAvatar] = useState(avatar);
  const [pseudo, setPseudo] = useState(depart);
  const visage = dessiner({ style, casque: "sans" });
  return (
    <CoqueEleve sansEntete>
      <Entete titre={deja ? t("changer") : t("titre", { prenom })}>{t("texte")}</Entete>
      <div className={css.colonnes}>
        <div className={css.apercu}>
          <div className={css.grand}>
            <Portrait taille={210} personnage={visage} />
            {casque === "sans" ? null : (
              <svg width="210" height="210" viewBox="0 0 64 64" aria-hidden="true" className={css.casque}>
                <path d="M16 24A16 14 0 0 1 48 24L52 26H12Z" fill={COULEURS_CASQUE[casque]} stroke="#141B3D" strokeWidth=".6" />
              </svg>
            )}
          </div>
          <strong className={css.nom}>{pseudo}</strong>
        </div>
        <Carte ecart={12} className={css.choix}>
          <Titre niveau={3}>{t("personnage")}</Titre>
          <div role="group" aria-label={t("personnageCourt")} className={css.styles}>
            {STYLES.map((p, i) => (
              <button key={i} type="button" disabled={!pret} aria-pressed={style === i + 1} onClick={() => setAvatar({ style: i + 1, casque })} className={css.option}>
                <span className={css.visage}>
                  <Portrait taille={64} personnage={p} />
                </span>
                <strong className={css.libelle}>{t("style", { numero: i + 1 })}</strong>
              </button>
            ))}
          </div>
          <Titre niveau={3}>{t("casque")}</Titre>
          <ChoixSegmente etiquette={t("casqueCourt")} options={CASQUES.map((c) => ({ valeur: c, texte: t(`casques.${c}`), disabled: !pret }))} valeur={casque} onChange={(c) => setAvatar({ style, casque: c })} />
          <Titre niveau={3}>{t("nom")}</Titre>
          <div role="group" aria-label={t("pseudo")} className={css.pseudos}>
            {pseudos.map((p) => (
              <button key={p} type="button" disabled={!pret} aria-pressed={pseudo === p} onClick={() => setPseudo(p)} className={css.option}>
                <strong className={css.libelle}>{p}</strong>
              </button>
            ))}
          </div>
          <Texte taille={16} gris>
            {t("secret")}
          </Texte>
          <form action={envoyer} className={commun.form}>
            <input type="hidden" name="style" value={style} />
            <input type="hidden" name="casque" value={casque} />
            <input type="hidden" name="pseudo" value={pseudo} />
            <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
              {t(deja ? "garder" : "entrer")}
            </Bouton>
          </form>
          <Souci>{message(reponse)}</Souci>
        </Carte>
      </div>
    </CoqueEleve>
  );
}
