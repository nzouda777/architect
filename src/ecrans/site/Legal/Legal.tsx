import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { messages } from "@/messages";
import { DOCUMENTS, route, type DocumentLegal } from "@/routes";
import { Aller, cx } from "@/ui";
import { PageSite, Section } from "../Vitrine";
import css from "./Legal.module.css";

/** Études citées dans « Méthode et sources ». */
const ETUDES = {
  sailer: "https://link.springer.com/article/10.1007/s10648-019-09498-w",
  adesope: "https://education.wsu.edu/documents/2018/01/rethinking-use-tests.pdf/",
  wisniewski: "https://www.frontiersin.org/articles/10.3389/fpsyg.2019.03087/full",
};
const etude = (adresse: string) =>
  function Etude(mots: ReactNode) {
    return (
      <a href={adresse} rel="noreferrer">
        {mots}
      </a>
    );
  };
const BALISES = {
  b: (mots: ReactNode) => <b>{mots}</b>,
  /** Une information que le propriétaire doit encore donner. */
  vide: (mots: ReactNode) => <span className={css.vide}>{mots}</span>,
  saut: () => <br />,
  contact: (mots: ReactNode) => <Aller href={route("Contact")}>{mots}</Aller>,
  sailer: etude(ETUDES.sailer),
  adesope: etude(ETUDES.adesope),
  wisniewski: etude(ETUDES.wisniewski),
};

/**
 * Un document. Dans les messages, chaque bloc est nommé par ce qu'il est : `titre1`, `texte1`, `liste1`. Ils s'affichent dans l'ordre du fichier.
 * L'avis « Projet de texte » reste tant qu'un juriste n'a pas validé.
 */
function Document({ document }: { document: DocumentLegal }) {
  const { avis, blocs } = messages.site.Legal.documents[document] as { avis?: string; blocs: Record<string, string | Record<string, string>> };
  const t = useTranslations("site.Legal.documents");
  // Les clés viennent du fichier lui-même : elles existent toujours.
  const riche = (cle: string) => t.rich(`${document}.blocs.${cle}` as Parameters<typeof t.rich>[0], BALISES);
  return (
    <article className={css.document}>
      <h2>{t(`${document}.titre`)}</h2>
      {avis ? <p className={css.avis}>{avis}</p> : null}
      {Object.entries(blocs).map(([cle, bloc]) =>
        typeof bloc !== "string" ? (
          <ul key={cle}>
            {Object.keys(bloc).map((point) => (
              <li key={point}>{riche(`${cle}.${point}`)}</li>
            ))}
          </ul>
        ) : cle.startsWith("titre") ? (
          <h3 key={cle}>{riche(cle)}</h3>
        ) : (
          <p key={cle}>{riche(cle)}</p>
        ),
      )}
    </article>
  );
}

export function Legal({ document }: { document: DocumentLegal }) {
  const t = useTranslations("site.Legal");
  return (
    <PageSite recit>
      <Section className={css.page}>
        <nav aria-label={t("navigation")} className={css.menu}>
          <h1 className={css.titre}>{t("titre")}</h1>
          {DOCUMENTS.map((d) => (
            <Aller key={d} href={route("Legal", { document: d })} aria-current={d === document ? "page" : undefined} className={cx(css.entree, d === document && css.actif)}>
              {t(`documents.${d}.onglet`)}
            </Aller>
          ))}
        </nav>
        <div className={css.contenu}>
          <Document document={document} />
        </div>
      </Section>
    </PageSite>
  );
}
