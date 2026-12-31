"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import type { ActionServeur } from "@/server/acces/cadre";
import { cx } from "@/ui";
import type { TypeJeu } from "../contrats";
import { useLancer } from "../gestes";
import css from "./MoteurIA.module.css";

const LIBERTES = ["fidele", "equilibre", "creatif"] as const;
const PROGRAMMES = ["QC", "ON", "NB"] as const;
const GARDES = ["relecture", "source", "noms", "photos"] as const;
export interface ReglagesVue {
  liberte: (typeof LIBERTES)[number];
  programme: (typeof PROGRAMMES)[number];
  quotaGratuit: number;
  quotaPro: number;
  alerte: number;
  budgetCents: number;
  photos: boolean;
}
const NOMBRES = [["quotaGratuit", 0, 1000], ["quotaPro", 0, 10_000], ["alerte", 1, 100]] as const;
const piste = (on: boolean) => ({ background: on ? "#1B6B3C" : "#8A94C4", justifyContent: on ? "flex-end" : "flex-start" });

/** AdminIAReglages. Les trois premières règles de sécurité n'ont pas de bouton qui marche : le serveur n'accepte même pas la demande. */
export function Reglages({ depart, qualite, regler }: { depart: ReglagesVue; qualite: readonly { type: TypeJeu; pourcent: number }[]; regler?: ActionServeur<{ etat: "fait" }> }) {
  const t = useTranslations("ia.MoteurIA.reglages");
  const tm = useTranslations("ia.MoteurIA");
  const [r, setR] = useState(depart);
  const [champs, setChamps] = useState({ quotaGratuit: String(depart.quotaGratuit), quotaPro: String(depart.quotaPro), alerte: String(depart.alerte), budget: String(depart.budgetCents / 100) });
  const [garde, setGarde] = useState(false);
  const { souci, setSouci, occupe, demander, lancer } = useLancer();
  const ecrire = (cle: keyof typeof champs, v: string) => {
    setChamps({ ...champs, [cle]: v });
    setGarde(false);
  };
  const choisir = (avec: Partial<ReglagesVue>) => {
    setR({ ...r, ...avec });
    setGarde(false);
  };
  const enregistrer = () => {
    if (!regler) return;
    const n = Object.fromEntries(NOMBRES.map(([cle]) => [cle, Number(champs[cle] || NaN)]));
    const dollars = Number(champs.budget.replace(",", ".") || NaN);
    if (NOMBRES.some(([cle, min, max]) => !Number.isInteger(n[cle]) || n[cle]! < min || n[cle]! > max) || !(dollars >= 0 && dollars <= 1_000_000)) return setSouci(t("nombre"));
    lancer(async () => {
      if (await demander(regler, { ...r, ...n, budgetCents: Math.round(dollars * 100) })) setGarde(true);
    });
  };
  return (
    <div className={css.rang}>
      <section className={css.reglages}>
        <h2 className={css.reglagesTitre}>{t("titre")}</h2>
        <div>
          <strong>{t("liberte")}</strong>
          <div role="group" aria-label={t("liberte")} className={css.libertes}>
            {LIBERTES.map((x) => (
              <button key={x} type="button" onClick={() => choisir({ liberte: x })} aria-pressed={r.liberte === x} className={css.liberte} style={r.liberte === x ? { background: "#141B3D", color: "#FFFFFF" } : { background: "transparent", color: "#141B3D" }}>
                {t(`libertes.${x}`)}
              </button>
            ))}
          </div>
          <div className={css.exemple}>
            <strong>{t("exemple")} </strong>
            {t(`exemples.${r.liberte}`)}
          </div>
        </div>
        <div className={css.champs}>
          <label className={css.champ}>
            {t("programme")}
            <select value={r.programme} onChange={(e) => choisir({ programme: PROGRAMMES.find((p) => p === e.target.value) ?? "QC" })} className={css.saisie}>
              {PROGRAMMES.map((p) => (
                <option key={p} value={p}>
                  {t(`programmes.${p}`)}
                </option>
              ))}
            </select>
          </label>
          {NOMBRES.map(([cle, min, max]) => (
            <label key={cle} className={css.champ}>
              {t(cle)}
              <input type="number" min={min} max={max} value={champs[cle]} onChange={(e) => ecrire(cle, e.target.value)} className={css.saisie} />
            </label>
          ))}
          {regler ? (
            <label className={css.champ}>
              {t("budget")}
              <input type="number" min={0} step="0.01" value={champs.budget} onChange={(e) => ecrire("budget", e.target.value)} className={css.saisie} />
            </label>
          ) : null}
        </div>
        <div>
          <h3 className={css.securite}>{t("securite")}</h3>
          {GARDES.map((x) => {
            const fixe = x !== "photos";
            const on = fixe || r.photos;
            return (
              <button key={x} type="button" role="switch" aria-checked={on} disabled={fixe} onClick={() => choisir({ photos: !r.photos })} className={css.garde}>
                <span className={css.souple}>
                  <strong className={css.bloc}>{t(`gardes.${x}.0`)}</strong>
                  {t(`gardes.${x}.1`)}
                </span>
                <span className={css.pisteFixe} style={piste(on)}>
                  <span className={css.rond} />
                </span>
              </button>
            );
          })}
        </div>
        {regler ? (
          <>
            <p className={css.sansMargeGris}>{t("photosFermees")}</p>
            <Souci>{souci}</Souci>
            <button type="button" onClick={enregistrer} disabled={occupe} className={cx(css.valider, css.enregistrer)}>
              {t("garder")}
            </button>
            <p aria-live="polite" className={css.sansMarge}>
              {garde ? t("garde") : ""}
            </p>
          </>
        ) : null}
      </section>
      <section className={css.qualite}>
        <h2 className={css.reglagesTitre}>{t("qualite")}</h2>
        <p className={css.qualiteTexte}>{t(!regler ? "qualiteTexte" : qualite.length ? "qualiteVraie" : "qualiteVide")}</p>
        {qualite.map((q) => (
          <div key={q.type} className={css.mesure}>
            <span>{tm(`types.${q.type}.nom`)}</span>
            <span className={css.jauge}>
              <span className={css.remplissage} style={{ width: `${q.pourcent}%`, background: q.pourcent < 70 ? "#C8401A" : "#2340C8" }} />
            </span>
            <strong className={css.valeur}>{q.pourcent} %</strong>
          </div>
        ))}
      </section>
    </div>
  );
}
