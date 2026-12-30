import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { route } from "@/routes";
import { BoutonLien, Rang, Texte, Titre } from "@/ui";
import { CoursIA, PrfDefi, PrfDirect } from "../apercus";
import { Chapeau, PageSite, Section, SectionApercu, SectionFinale, type Fond } from "../Vitrine";

/** Le mode tableau demande un compte : son lien mène à la page d'aide qui l'explique. Voir docs/decisions.md. */
const BLOCS: { cle: "CoursIA" | "PrfDefi" | "PrfDirect"; href: string; fond: Fond; inverse?: boolean; hauteur?: number; ecran: ReactNode }[] = [
  { cle: "CoursIA", href: route("Inscription"), fond: "blanc", hauteur: 1161, ecran: <CoursIA /> },
  { cle: "PrfDefi", href: route("Inscription"), fond: "creme", inverse: true, hauteur: 820, ecran: <PrfDefi /> },
  { cle: "PrfDirect", href: route("SitArticle", { article: "jouer-sans-appareil" }), fond: "lavande", ecran: <PrfDirect /> },
];

export function SitEnseignants() {
  const t = useTranslations("site.SitEnseignants");
  return (
    <PageSite>
      <Section fond="nuit" pile="serre">
        <Titre aspect="vitrine">{t("titre")}</Titre>
        <Chapeau>{t("texte")}</Chapeau>
        <Rang>
          <BoutonLien variante="y" grand href={route("Inscription")}>
            {t("creer")}
          </BoutonLien>
          <BoutonLien variante="s" grand href={route("SitJeux")}>
            {t("voir")}
          </BoutonLien>
        </Rang>
      </Section>
      {BLOCS.map(({ cle, href, ...section }) => (
        <SectionApercu key={cle} {...section}>
          <Titre niveau={2} aspect="bloc">
            {t(`${cle}.titre`)}
          </Titre>
          <Texte taille={20}>{t(`${cle}.texte`)}</Texte>
          <BoutonLien variante="d" href={href}>
            {t(`${cle}.lien`)}
          </BoutonLien>
        </SectionApercu>
      ))}
      <SectionFinale
        titre={
          <Titre niveau={2} aspect="bloc">
            {t("fin")}
          </Titre>
        }
      >
        <BoutonLien variante="y" grand href={route("Inscription")}>
          {t("creer")}
        </BoutonLien>
      </SectionFinale>
    </PageSite>
  );
}
