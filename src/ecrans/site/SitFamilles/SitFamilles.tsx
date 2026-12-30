import { useMessages, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { route } from "@/routes";
import { BoutonLien, Icone, Rang, Texte, Titre } from "@/ui";
import { FamBilan, FamTemps } from "../apercus";
import { Chapeau, PageSite, Section, SectionApercu, SectionFinale, type Fond } from "../Vitrine";
import css from "./SitFamilles.module.css";

const BLOCS: { cle: "FamBilan" | "FamTemps"; fond: Fond; inverse?: boolean; hauteur?: number; ecran: ReactNode }[] = [
  { cle: "FamBilan", fond: "blanc", hauteur: 900, ecran: <FamBilan /> },
  { cle: "FamTemps", fond: "creme", inverse: true, ecran: <FamTemps /> },
];

export function SitFamilles() {
  const t = useTranslations("site.SitFamilles");
  const { refus } = useMessages().site.SitFamilles;
  return (
    <PageSite>
      <Section fond="lac" pile="serre">
        <Titre aspect="vitrine">{t("titre")}</Titre>
        <Chapeau>{t("texte")}</Chapeau>
        <Rang>
          <BoutonLien variante="y" grand href={route("CptParent")}>
            {t("creer")}
          </BoutonLien>
          <BoutonLien variante="s" grand href={route("Tarifs")}>
            {t("offre")}
          </BoutonLien>
        </Rang>
      </Section>
      {BLOCS.map(({ cle, ...section }) => (
        <SectionApercu key={cle} {...section}>
          <Titre niveau={2} aspect="bloc">
            {t(`${cle}.titre`)}
          </Titre>
          <Texte taille={20}>{t(`${cle}.texte`)}</Texte>
          <BoutonLien variante="d" href={route("CptParent")}>
            {t(`${cle}.lien`)}
          </BoutonLien>
        </SectionApercu>
      ))}
      <Section pile="large">
        <Titre niveau={2} aspect="bloc">
          {t("jamais")}
        </Titre>
        <div className={css.refus}>
          {refus.map((r) => (
            <div key={r.titre} className={css.un}>
              <Icone nom="croix" taille={30} trait={3.4} couleur="#C8401A" />
              <h3 className={css.titre}>{r.titre}</h3>
              <Texte taille={17}>{r.texte}</Texte>
            </div>
          ))}
        </div>
      </Section>
      <SectionFinale
        titre={
          <Titre niveau={2} aspect="bloc">
            {t("fin")}
          </Titre>
        }
      >
        <BoutonLien variante="y" grand href={route("CptParent")}>
          {t("creer")}
        </BoutonLien>
      </SectionFinale>
    </PageSite>
  );
}
