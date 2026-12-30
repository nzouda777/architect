"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { cx } from "@/ui";
import { BORNES_IA, type CoursVue, type LigneVue, type TypeVue } from "../contrats";
import type { FauteVue, GestesIA } from "../gestes";
import { useLignes } from "../useLignes";
import { Apercu } from "./Apercu";
import css from "./MoteurIA.module.css";

const GRIS = { background: "#DDE1F3", color: "#4A5275" };
const BLEU = { background: "#2340C8", color: "#FFFFFF" };

export function useFaute() {
  const t = useTranslations("ia.fautes");
  return (f: FauteVue, type: TypeVue["type"]): string => (t.has(f.code as "vide") ? t(f.code as "peu", { n: f.n ?? BORNES_IA[type].min, max: type === "mots" ? 10 : 12 }) : t("jeu"));
}

/** Les lignes proposées pour un type de jeu, leur source, leurs doutes, et l'aperçu élève. */
export function Proposition({ v, gestes, modifiable, minimum }: { v: TypeVue; cours: CoursVue; gestes?: GestesIA; modifiable: boolean; minimum: number }) {
  const t = useTranslations("ia.MoteurIA.jeu");
  const tia = useTranslations("ia");
  const texteFaute = useFaute();
  const x = useLignes(v, gestes, (cle) => tia(`erreurs.${cle}`));
  const [ouverte, setOuverte] = useState<string | null>(null);
  const gardees = x.lignes.filter((l) => l.garde);
  const peu = gardees.length < minimum;
  const ferme = !modifiable || x.occupe;
  const fini = v.reserve === 0;
  return (
    <div className={css.rang}>
      <div className={css.lignes}>
        {x.lignes.map((l) => {
          const fautes = x.fautes.filter((f) => f.ligne === l.id);
          return (
            <div key={l.id} className={css.ligne} style={{ background: "#EDF0FF", opacity: l.garde ? 1 : 0.5 }}>
              <div className={css.ligneHaut}>
                <textarea
                  aria-label={t("contenu")}
                  aria-invalid={fautes.length > 0 || undefined}
                  rows={Math.min(4, Math.ceil(l.a.length / 21))}
                  value={l.a}
                  readOnly={!modifiable}
                  onChange={(e) => x.changer(l.id, { a: e.target.value.replace(/\n/g, " ") })}
                  onBlur={() => l.doute === "corrigee" && x.enregistrer()}
                  className={css.ligneTexte}
                />
                <button type="button" aria-pressed={!l.garde} disabled={ferme} onClick={() => x.enregistrer(x.changer(l.id, { garde: !l.garde }))} className={css.retirer}>
                  {t(l.garde ? "retirer" : "remettre")}
                </button>
              </div>
              <p className={css.ligneDetail}>
                <strong>{tia(`MoteurIA.types.${v.type}.detail`, { b: l.b })}</strong> <span className={css.gris}>{l.phrase ? t("source", { n: l.phrase }) : t("sansSource")}</span>
              </p>
              {gestes ? (
                <Details l={l} v={v} ouverte={ouverte === l.id} ouvrir={() => setOuverte(ouverte === l.id ? null : l.id)} modifiable={modifiable} changer={(avec) => x.changer(l.id, avec)} enregistrer={() => x.enregistrer()} />
              ) : null}
              {l.doute && l.garde ? (
                <p className={css.doute}>
                  <strong>{tia("doutes.titre")}</strong> : {tia(`doutes.${l.doute}`)}
                </p>
              ) : null}
              {fautes.map((f, i) => (
                <p key={i} role="alert" className={cx(css.doute, css.faute)}>
                  {texteFaute(f, v.type)}
                </p>
              ))}
            </div>
          );
        })}
        {modifiable ? (
          <button type="button" onClick={x.autre} disabled={fini || x.occupe} className={css.bouton} style={{ color: fini ? "#4A5275" : "#2340C8" }}>
            {t(fini ? "fini" : "plus")}
          </button>
        ) : null}
        {v.refusees ? <p className={css.gris}>{t("refusees", { n: v.refusees })}</p> : null}
      </div>
      <div className={css.apercu}>
        <strong>{t("apercu")}</strong>
        <Apercu type={v.type} lignes={gardees} etals={v.etals} />
        <button type="button" aria-pressed={x.valide} disabled={peu || ferme} onClick={() => (x.valide ? x.devalider() : x.valider())} className={css.valider} style={peu ? GRIS : x.valide ? { background: "#D3F1E2", color: "#0F5A3C" } : BLEU}>
          {peu ? t("gardez", { n: minimum }) : t(x.valide ? "valide" : "valider")}
        </button>
        {x.fautes
          .filter((f) => !f.ligne)
          .map((f, i) => (
            <Souci key={i}>{texteFaute(f, v.type)}</Souci>
          ))}
        <Souci>{x.souci}</Souci>
      </div>
    </div>
  );
}

/** Tout ce que l'élève verra d'une ligne et que la maquette ne montre pas : choix, explication, réponse. Relire, c'est pouvoir tout lire. */
export function Details({ l, v, ouverte, ouvrir, modifiable, changer, enregistrer }: { l: LigneVue; v: TypeVue; ouverte: boolean; ouvrir: () => void; modifiable: boolean; changer: (avec: Partial<LigneVue>) => void; enregistrer: () => void }) {
  const t = useTranslations("ia.MoteurIA.jeu");
  const fixe = v.type === "phrase";
  const champ = { className: css.saisie, onBlur: enregistrer } as const;
  return (
    <>
      {v.type === "quiz" ? <p className={css.ligneDetail}>{l.choix?.join(" / ")}{l.explication ? `. ${l.explication}` : ""}</p> : null}
      {fixe || !modifiable ? null : (
        <button type="button" aria-expanded={ouverte} onClick={ouvrir} className={css.modifier}>
          {t(ouverte ? "fermer" : "modifier")}
        </button>
      )}
      {ouverte ? (
        <div className={css.details}>
          {v.type === "tri" ? (
            <select aria-label={t("bonne")} value={l.b} onChange={(e) => changer({ b: e.target.value })} {...champ}>
              {v.etals.map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
          ) : v.type === "quiz" ? (
            <>
              {(l.choix ?? []).map((c, i) => (
                <label key={i} className={css.choix}>
                  <input type="radio" name={`bonne-${l.id}`} aria-label={`${t("bonne")} : ${c}`} checked={c === l.b} onChange={() => changer({ b: c })} onBlur={enregistrer} />
                  <input type="text" aria-label={t("choix", { n: i + 1 })} value={c} onChange={(e) => changer({ choix: l.choix!.map((y, k) => (k === i ? e.target.value : y)), ...(c === l.b ? { b: e.target.value } : {}) })} {...champ} />
                </label>
              ))}
              <label className={css.gras}>
                {t("explication")}
                <textarea rows={2} value={l.explication ?? ""} onChange={(e) => changer({ explication: e.target.value.replace(/\n/g, " ") })} {...champ} />
              </label>
            </>
          ) : (
            <textarea aria-label={t("bonne")} rows={2} value={l.b} onChange={(e) => changer({ b: e.target.value.replace(/\n/g, " ") })} {...champ} />
          )}
        </div>
      ) : null}
    </>
  );
}
