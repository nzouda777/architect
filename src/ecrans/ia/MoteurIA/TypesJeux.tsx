"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import type { ActionServeur } from "@/server/acces/cadre";
import { TYPES, type TypeJeu } from "../contrats";
import { DESSINS } from "../dessins";
import { useLancer } from "../gestes";
import css from "./MoteurIA.module.css";

const piste = (on: boolean) => ({ background: on ? "#1B6B3C" : "#8A94C4", justifyContent: on ? "flex-end" : "flex-start" });

/** AdminIATypes : ce que l'IA cherche pour chaque jeu, et l'interrupteur. En pause, le type n'est plus proposé ; les jeux déjà validés restent. */
export function TypesJeux({ offerts, offrir }: { offerts: readonly TypeJeu[]; offrir?: ActionServeur<{ etat: "fait"; offert: boolean }> }) {
  const t = useTranslations("ia.MoteurIA");
  const [on, setOn] = useState<readonly TypeJeu[]>(offerts);
  const { souci, occupe, demander, lancer } = useLancer();
  const basculer = (x: TypeJeu) => {
    const offert = !on.includes(x);
    const appliquer = () => setOn((l) => (offert ? [...l, x] : l.filter((y) => y !== x)));
    if (!offrir) return appliquer();
    lancer(async () => {
      if (await demander(offrir, { type: x, offert })) appliquer();
    });
  };
  return (
    <>
      <Souci>{souci}</Souci>
      <div className={css.regles}>
        {TYPES.map((x) => {
          const actif = on.includes(x);
          return (
            <section key={x} className={css.regle}>
              <div className={css.regleHaut} style={{ background: actif ? DESSINS[x].couleur : "#AEB8E6" }}>
                {DESSINS[x].tuiles.map((y, i) => (
                  <span key={i} className={css.regleSigne}>
                    {y}
                  </span>
                ))}
              </div>
              <div className={css.regleTexte}>
                <h2 className={css.sousTitre}>{t(`types.${x}.nom`)}</h2>
                <p className={css.sansMarge}>
                  <strong>{t("reglesTypes.cherche")} </strong>
                  {t(`types.${x}.besoin`)}
                </p>
                <p className={css.sansMargeGris}>{t(`types.${x}.bornes`)}</p>
                <button type="button" role="switch" aria-checked={actif} aria-label={t("reglesTypes.proposer", { nom: t(`types.${x}.nom`) })} disabled={occupe} onClick={() => basculer(x)} className={css.bascule}>
                  <span className={css.piste} style={piste(actif)}>
                    <span className={css.rond} />
                  </span>
                  {t(actif ? "reglesTypes.on" : "reglesTypes.off")}
                </button>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
