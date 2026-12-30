import { useTranslations } from "next-intl";
import { PageSite, Section } from "../Vitrine";
import css from "./Contact.module.css";
import { Formulaire } from "./Formulaire";

export function Contact() {
  const t = useTranslations("site.Contact");
  return (
    <PageSite recit>
      <Section fond="lavande" className={css.page}>
        <div className={css.intro}>
          <h1>{t("titre")}</h1>
          <p className={css.texte}>{t("texte")}</p>
          <div className={css.coordonnees}>
            {(["courriel", "telephone", "responsable"] as const).map((c) => (
              <div key={c} className={css.coordonnee}>
                <strong>{t(`coordonnees.${c}`)}</strong>
                <p>{t(`coordonnees.${c}Valeur`)}</p>
              </div>
            ))}
          </div>
        </div>
        <div className={css.carte}>
          <Formulaire />
        </div>
      </Section>
    </PageSite>
  );
}
