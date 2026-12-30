"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { Aller, BoutonLien, ChoixSegmente, cx, Titre } from "@/ui";
import { Chapeau, Section, SectionFinale } from "../Vitrine";
import { cheminEssai, FILTRES, jeuxDuFiltre, type Filtre } from "./jeux";
import css from "./SitJeux.module.css";

export function Catalogue() {
  const t = useTranslations("site.SitJeux");
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const jeux = jeuxDuFiltre(filtre);
  return (
    <>
      <Section fond="nuit" pile="serre">
        <Titre aspect="vitrine">{t("titre")}</Titre>
        <Chapeau>{t("texte")}</Chapeau>
        <ChoixSegmente ton="nuit" etiquette={t("matiere")} options={FILTRES.map((f) => ({ valeur: f, texte: t(`filtres.${f}`) }))} valeur={filtre} onChange={setFiltre} className={css.filtres} />
      </Section>
      <Section pile="large">
        <ul className={css.jeux}>
          {jeux.map((j) => (
            <li key={j.cle} className={css.place}>
              <Aller href={cheminEssai(j.cle)} className={cx(css.jeu, css[j.fond])}>
                <strong className={css.nom}>{t(`jeux.${j.cle}.nom`)}</strong>
                <span className={css.genre}>{t(`jeux.${j.cle}.genre`)}</span>
                <span className={css.matiere}>{t(`jeux.${j.cle}.matiere`)}</span>
              </Aller>
            </li>
          ))}
        </ul>
        {/* Lu par un lecteur d'écran quand le filtre change. */}
        <p role="status" className={css.annonce}>
          {filtre === "tous" ? null : t("resultat", { nombre: jeux.length })}
        </p>
      </Section>
      <SectionFinale
        titre={
          <Titre niveau={2} aspect="bloc">
            {t("fin")}
          </Titre>
        }
      >
        <BoutonLien variante="y" grand href={route("Inscription")}>
          {t("essayer")}
        </BoutonLien>
      </SectionFinale>
    </>
  );
}
