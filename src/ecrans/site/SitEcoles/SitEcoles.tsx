import { useMessages, useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Lien, Ligne, Rang, Texte, Titre, TitreDetail } from "@/ui";
import { EcoRapport } from "../apercus";
import { Chapeau, PageSite, Section, SectionApercu, SectionFinale } from "../Vitrine";
import css from "./SitEcoles.module.css";

/** Les écrans de l'école demandent un compte : leurs liens mènent au texte public correspondant. Voir docs/decisions.md. */
const QUESTIONS = [
  { cle: "donnees", href: route("Legal", { document: "confidentialite" }) },
  { cle: "accord", href: route("Legal", { document: "enfants" }) },
  { cle: "payer", href: route("EcoDevis") },
] as const;

export function SitEcoles() {
  const t = useTranslations("site.SitEcoles");
  const { semaines } = useMessages().site.SitEcoles;
  return (
    <PageSite>
      <Section fond="violet" pile="serre">
        <Titre aspect="vitrine">{t("titre")}</Titre>
        <Chapeau>{t("texte")}</Chapeau>
        <Rang>
          <BoutonLien variante="y" grand href={route("EcoDevis")}>
            {t("soumission")}
          </BoutonLien>
          <BoutonLien variante="s" grand href={route("Contact")}>
            {t("parler")}
          </BoutonLien>
        </Rang>
      </Section>
      <SectionApercu hauteur={860} ecran={<EcoRapport />}>
        <Titre niveau={2} aspect="bloc">
          {t("EcoRapport.titre")}
        </Titre>
        <Texte taille={20}>{t("EcoRapport.texte")}</Texte>
        <BoutonLien variante="d" href={route("EcoDevis")}>
          {t("EcoRapport.lien")}
        </BoutonLien>
      </SectionApercu>
      <Section fond="lavande" pile="large">
        <Titre niveau={2} aspect="bloc">
          {t("rentree")}
        </Titre>
        <div className={css.semaines}>
          {semaines.map((s) => (
            <div key={s.titre} className={css.semaine}>
              <strong className={css.numero}>{s.titre}</strong>
              <Texte taille={17}>{s.texte}</Texte>
            </div>
          ))}
        </div>
        <Texte taille={16} gris>
          {t("calendrier")}
        </Texte>
      </Section>
      <Section pile="large">
        <Titre niveau={2} aspect="bloc">
          {t("comite")}
        </Titre>
        <div>
          {QUESTIONS.map(({ cle, href }, i) => (
            <Ligne key={cle} premiere={i === 0} droite={<Lien href={href}>{t(`questions.${cle}.lien`)}</Lien>}>
              <TitreDetail titre={t(`questions.${cle}.titre`)} detail={t(`questions.${cle}.texte`)} />
            </Ligne>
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
        <BoutonLien variante="y" grand href={route("EcoDevis")}>
          {t("soumission")}
        </BoutonLien>
      </SectionFinale>
    </PageSite>
  );
}
