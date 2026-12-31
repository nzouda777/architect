import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Rang, RondIcone, Texte, Titre } from "@/ui";
import { PageSite, Section } from "../Vitrine";
import css from "./EcoDevisOk.module.css";

/** `facture` : adresse d'un exemple de facture public. Sans elle, le bouton n'est pas montré. */
export function EcoDevisOk({ courriel, demo, pdf, facture }: { courriel: string; demo: boolean; pdf?: boolean; facture?: string }) {
  const t = useTranslations("site.EcoDevisOk");
  return (
    <PageSite>
      <Section pile="serre">
        <RondIcone icone="coche" ton="reussite" />
        <Titre aspect="vitrine">{t("titre")}</Titre>
        <Texte taille={20} className={css.texte}>
          {t(pdf ? (demo ? "pdf" : "pdfSansDemo") : demo ? "avecDemo" : "sansDemo", { courriel })}
        </Texte>
        <Rang>
          {facture ? (
            <BoutonLien variante="s" grand href={facture} download>
              {t("facture")}
            </BoutonLien>
          ) : null}
          <BoutonLien grand href={route("Accueil")}>
            {t("accueil")}
          </BoutonLien>
        </Rang>
      </Section>
    </PageSite>
  );
}
