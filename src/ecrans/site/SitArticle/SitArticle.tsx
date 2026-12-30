import { useTranslations } from "next-intl";
import { messages } from "@/messages";
import { route } from "@/routes";
import { BoutonLien, Lien, Rang, Texte, Titre } from "@/ui";
import { ACTIONS, type Article } from "../SitAide/articles";
import { PageSite, Section } from "../Vitrine";
import { Avis } from "./Avis";
import css from "./SitArticle.module.css";

export function SitArticle({ article }: { article: Article }) {
  const t = useTranslations("site.SitArticle");
  const a = useTranslations("site.articles");
  return (
    <PageSite>
      <Section className={css.page}>
        <Lien href={route("SitAide")}>{t("retour")}</Lien>
        <Titre aspect="vitrine">{a(`${article}.titre`)}</Titre>
        <Texte taille={16} gris>
          {t("lecture", { minutes: messages.site.articles[article].minutes })}
        </Texte>
        <div className={css.texte}>
          <Texte>{a(`${article}.intro`)}</Texte>
          {(["a", "b", "c"] as const).flatMap((e) => [
            <h2 key={e} className={css.etape}>
              {a(`${article}.etapes.${e}.titre`)}
            </h2>,
            <Texte key={`${e}-texte`}>{a(`${article}.etapes.${e}.texte`)}</Texte>,
          ])}
          <Rang>
            <BoutonLien href={ACTIONS[article]}>{a(`${article}.action`)}</BoutonLien>
          </Rang>
          <Avis key={article} article={article} />
        </div>
      </Section>
    </PageSite>
  );
}
