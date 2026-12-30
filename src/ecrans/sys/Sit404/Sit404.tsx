import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Rang, Texte, Titre } from "@/ui";
import { PageSysteme } from "../PageSysteme";
import css from "../PageSysteme.module.css";

export function Sit404() {
  const t = useTranslations("site.Sit404");
  return (
    <PageSysteme>
      <strong className={css.code}>{t("code")}</strong>
      <Titre aspect="vitrine">{t("titre")}</Titre>
      <Texte taille={20}>{t("texte")}</Texte>
      <Rang repartir="centre">
        <BoutonLien variante="y" grand href={route("Accueil")}>
          {t("accueil")}
        </BoutonLien>
        <BoutonLien variante="s" grand href={route("SitAide")}>
          {t("aide")}
        </BoutonLien>
      </Rang>
    </PageSysteme>
  );
}
