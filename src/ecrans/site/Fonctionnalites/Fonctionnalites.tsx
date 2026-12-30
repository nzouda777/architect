import { useMessages, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { JOUEUR_DEMO, MISSION_DEMO } from "@/ecrans/jeux/Monde/demonstration";
import { Monde } from "@/ecrans/jeux/Monde/Monde";
import { route } from "@/routes";
import { Aller } from "@/ui";
import { Ressource, Studio, StudioIA, Suivi } from "../apercus";
import { Appel, PageSite, Section, SectionApercu, SectionFinale, type Fond } from "../Vitrine";
import vitrine from "../Vitrine.module.css";
import css from "./Fonctionnalites.module.css";

type Outil = "StudioIA" | "Studio" | "Monde" | "Suivi" | "Ressource";
/** Les écrans de l'application demandent un compte : chaque lien mène à la page publique qui permet de commencer. Voir docs/decisions.md. */
const OUTILS: { cle: Outil; href: string; fond: Fond; inverse?: boolean; hauteur?: number; ecran: ReactNode }[] = [
  { cle: "StudioIA", href: route("Inscription"), fond: "blanc", hauteur: 900, ecran: <StudioIA /> },
  { cle: "Studio", href: route("Inscription"), fond: "creme", inverse: true, hauteur: 780, ecran: <Studio /> },
  { cle: "Monde", href: route("SitJeux"), fond: "blanc", ecran: <Monde joueur={JOUEUR_DEMO} mission={MISSION_DEMO} integre /> },
  { cle: "Suivi", href: route("SitEnseignants"), fond: "lavande", inverse: true, hauteur: 880, ecran: <Suivi /> },
  { cle: "Ressource", href: route("SitEnseignants"), fond: "blanc", hauteur: 750, ecran: <Ressource /> },
];

export function Fonctionnalites() {
  const t = useTranslations("site.Fonctionnalites");
  const textes = useMessages().site.Fonctionnalites;
  return (
    <PageSite recit>
      <Section fond="nuit" className={css.heros}>
        <h1 className={css.titre}>{t("titre")}</h1>
        <p className={vitrine.chapeau}>{t("texte")}</p>
        <Appel href={route("Inscription")}>{t("creer")}</Appel>
      </Section>
      {OUTILS.map(({ cle, href, ...section }) => (
        <SectionApercu key={cle} {...section}>
          <h2>{t(`${cle}.titre`)}</h2>
          <p className={css.texte}>{t(`${cle}.texte`)}</p>
          <ul className={css.points}>
            {textes[cle].points.map((point) => (
              <li key={point}>
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M3 10L8 15L17 5" fill="none" stroke="#C8401A" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {point}
              </li>
            ))}
          </ul>
          <Aller href={href} className={css.lien}>
            {t(`${cle}.lien`)}
          </Aller>
        </SectionApercu>
      ))}
      <SectionFinale titre={<h2 className={vitrine.finTitre}>{t("fin")}</h2>}>
        <Appel href={route("Inscription")}>{t("creer")}</Appel>
      </SectionFinale>
    </PageSite>
  );
}
