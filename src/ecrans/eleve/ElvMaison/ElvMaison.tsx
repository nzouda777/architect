"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Carte, CoqueEleve, Rang, Texte, Titre, type Eleve } from "@/ui";
import { DECORS, MaisonDecors, type Decors } from "../MaisonDecors";
import css from "./ElvMaison.module.css";


export function ElvMaison({ eleve, briques, decors }: { eleve: Eleve; briques: number; decors: Decors }) {
  const t = useTranslations("eleve.ElvMaison");
  const [poses, setPoses] = useState(decors);
  return (
    <CoqueEleve actif="ElvMaison" eleve={eleve}>
      <Rang repartir="entre">
        <div className={css.intro}>
          <Titre aspect="eleve">{t("titre")}</Titre>
          <Texte taille={19}>{t("niveau", { niveau: eleve.niveau })}</Texte>
        </div>
        <strong className={css.briques}>{t("briques", { nombre: briques })}</strong>
      </Rang>
      <div className={css.colonnes}>
        <div className={css.maison}>
          <MaisonDecors decors={poses} etiquette={t("dessin")} className={css.dessin} />
        </div>
        <Carte ecart={10} className={css.choix}>
          <Titre niveau={2}>{t("poser")}</Titre>
          {DECORS.map((d) => (
            <button key={d} type="button" aria-pressed={poses[d]} onClick={() => setPoses({ ...poses, [d]: !poses[d] })} className={css.decor}>
              {t(`decors.${d}.nom`)}
              <span className={css.prix}>{t(`decors.${d}.prix`)}</span>
            </button>
          ))}
          <Texte taille={16} gris>
            {t("regle")}
          </Texte>
        </Carte>
      </div>
    </CoqueEleve>
  );
}
