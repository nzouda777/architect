"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import type { Reponse } from "@/server/acces/cadre";
import { acheterDecor, poserDecor } from "@/server/actions/maison";
import { Bouton, Carte, CoqueEleve, cx, Etiquette, Note, Rang, Texte, Titre, type Eleve } from "@/ui";
import { usePret } from "../Espace";
import { DECORS, MaisonDecors, type Decor, type Decors } from "../MaisonDecors";
import css from "./ElvMaison.module.css";

export interface DonneesMaison {
  eleve: Eleve;
  briques: number;
  decors: Decors;
  /** Briques avant le niveau suivant. */
  encore: number;
  /** La vraie maison. Absent sur la maquette, où l'on pose et retire sans rien acheter. */
  reel?: {
    /** Un décor à soi se pose et se retire sans payer de nouveau. */
    aMoi: Decors;
    /** Le prix vient du catalogue. `null` : le décor n'est plus proposé. */
    prix: Record<Decor, number | null>;
    /** Le titre gagné en tournoi, pendant son mois. */
    titre: string | null;
  };
}

export function ElvMaison({ eleve, briques, decors, encore, reel }: DonneesMaison) {
  const t = useTranslations("eleve.ElvMaison");
  const message = useMessage();
  const pret = usePret();
  const [poses, setPoses] = useState(decors);
  const [aMoi, setAMoi] = useState(reel?.aMoi);
  const [solde, setSolde] = useState(briques);
  const [voulu, setVoulu] = useState<Decor | null>(null);
  const [pris, setPris] = useState(false);
  const [souci, setSouci] = useState<Reponse<unknown> | null>(null);
  const [enCours, lancer] = useTransition();
  const manque = voulu ? (reel?.prix[voulu] ?? 0) - solde : 0;

  function toucher(d: Decor) {
    setSouci(null);
    setPris(false);
    if (!reel) return setPoses({ ...poses, [d]: !poses[d] });
    if (!aMoi?.[d]) return setVoulu(voulu === d ? null : d);
    setVoulu(null);
    const pose = !poses[d];
    // La maison change tout de suite ; si l'envoi échoue, elle revient à ce qui est enregistré.
    setPoses((p) => ({ ...p, [d]: pose }));
    lancer(async () => {
      const r = await poserDecor({ decor: d, pose }).catch((): Reponse<never> => ({ etat: "refuse" }));
      if (r.etat === "ok") return;
      setPoses((p) => ({ ...p, [d]: !pose }));
      setSouci(r);
    });
  }
  function prendre(d: Decor) {
    setSouci(null);
    lancer(async () => {
      const r = await acheterDecor({ decor: d }).catch((): Reponse<never> => ({ etat: "refuse" }));
      if (r.etat !== "ok") return setSouci(r);
      setSolde(r.donnees.briques);
      if (r.donnees.etat === "pas_assez") return;
      setVoulu(null);
      if (r.donnees.etat === "inconnu") return setSouci({ etat: "refuse" });
      setAMoi((m) => m && { ...m, [d]: true });
      setPoses((p) => ({ ...p, [d]: true }));
      setPris(true);
    });
  }

  return (
    <CoqueEleve actif="ElvMaison" eleve={eleve}>
      <Rang repartir="entre">
        <div className={css.intro}>
          <Titre aspect="eleve">{t("titre")}</Titre>
          <Texte taille={19}>{t(reel ? "niveauReel" : "niveau", { niveau: eleve.niveau, encore })}</Texte>
        </div>
        <strong className={css.briques} role="status">
          {t("briques", { nombre: solde })}
        </strong>
      </Rang>
      <div className={css.colonnes}>
        <div className={css.maison}>
          {reel?.titre ? <Etiquette ton="attente">{reel.titre}</Etiquette> : null}
          <MaisonDecors decors={voulu ? { ...poses, [voulu]: true } : poses} etiquette={t("dessin")} className={css.dessin} />
        </div>
        <Carte ecart={10} className={css.choix}>
          <Titre niveau={2}>{t("poser")}</Titre>
          {DECORS.filter((d) => !reel || aMoi?.[d] || reel.prix[d] !== null).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={poses[d]}
              aria-expanded={reel && !aMoi?.[d] ? voulu === d : undefined}
              disabled={Boolean(reel) && (!pret || enCours)}
              onClick={() => toucher(d)}
              className={cx(css.decor, voulu === d && css.voulu)}
            >
              {t(`decors.${d}.nom`)}
              <span className={css.prix}>{!reel ? t(`decors.${d}.prix`) : aMoi?.[d] ? t("aToi") : t("prix", { nombre: reel.prix[d] ?? 0 })}</span>
            </button>
          ))}
          {voulu ? (
            <div role="group" aria-label={t(`decors.${voulu}.nom`)} className={css.question} data-lire="">
              {manque > 0 ? (
                <Note annonce>{t("manque", { nombre: manque })}</Note>
              ) : (
                <>
                  <Texte taille={18} role="status">
                    {t("question", { nom: t(`decors.${voulu}.nom`), nombre: reel?.prix[voulu] ?? 0 })}
                  </Texte>
                  <Rang>
                    <Bouton variante="y" enCours={enCours} onClick={() => prendre(voulu)}>
                      {t("prendre")}
                    </Bouton>
                    <Bouton variante="s" disabled={enCours} onClick={() => setVoulu(null)}>
                      {t("pasMaintenant")}
                    </Bouton>
                  </Rang>
                </>
              )}
            </div>
          ) : null}
          {pris ? (
            <Note ton="reussite" annonce>
              {t("pris")}
            </Note>
          ) : null}
          <Souci>{message(souci)}</Souci>
          <Texte taille={16} gris>
            {t("regle")}
          </Texte>
        </Carte>
      </div>
    </CoqueEleve>
  );
}
