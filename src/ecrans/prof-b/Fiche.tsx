import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { trouverMot } from "@/jeux/contenu/grille";
import { melanger } from "@/jeux/contenu/modeles";
import { cx } from "@/ui/cx";
import type { FicheVue, OptionsFiche } from "./contrats";
import css from "./Fiche.module.css";

/** Le jeu sur papier : la fiche, sa version simple avec les réponses mélangées, puis le corrigé sur sa propre page. */
export function Fiche({ fiche: f, options: o }: { fiche: FicheVue; options: OptionsFiche }) {
  const t = useTranslations("prof-b.fiche");
  if (f.modele === "cartes") return <CartesRectoVerso fiche={f} gros={o.gros} />;
  return (
    <>
      <Feuille f={f} gros={o.gros} niveau={o.niveaux ? t("standard") : null} />
      {o.niveaux ? <Feuille f={f} gros={o.gros} niveau={t("simple")} banque /> : null}
      {o.corrige ? (
        <section className={cx(css.feuille, o.gros && css.gros)}>
          <h2 className={css.titre}>{t("corrige", { titre: f.titre })}</h2>
          <ol className={css.lignes}>
            {f.lignes.map((l, i) => (
              <li key={i}>
                {l.question === l.reponse ? null : <>{l.question} </>}
                <strong>{l.reponse}</strong>
                {l.explication && !l.explication.endsWith(l.question) ? <div>{l.explication}</div> : null}
              </li>
            ))}
          </ol>
          {f.grille ? <GrilleMots f={f} montrer /> : null}
        </section>
      ) : null}
    </>
  );
}

function Feuille({ f, gros, niveau, banque }: { f: FicheVue; gros: boolean; niveau: string | null; banque?: boolean }) {
  const t = useTranslations("prof-b.fiche");
  const reponses = [...new Set(f.lignes.map((l) => l.reponse))];
  return (
    <section className={cx(css.feuille, gros && css.gros)}>
      <div className={css.haut}>
        <span>{t("prenom")}</span>
        <span>{t("date")}</span>
      </div>
      <h2 className={css.titre}>{f.titre}</h2>
      {niveau ? <p className={css.niveau}>{niveau}</p> : null}
      <p className={css.consigne}>
        {t("consigne", { m: f.modele })} {f.categories?.length ? t("categories", { liste: f.categories.join(", ") }) : null}
      </p>
      <Corps f={f} />
      {banque && f.modele !== "paires" && f.modele !== "quiz" ? (
        <p className={css.banque}>
          <strong>{t("banque")} :</strong> {melanger(reponses, f.titre).join(", ")}
        </p>
      ) : null}
    </section>
  );
}

function Corps({ f }: { f: FicheVue }): ReactNode {
  const t = useTranslations("prof-b.fiche");
  switch (f.modele) {
    case "paires": {
      const droite = melanger(f.lignes.map((l) => l.reponse), f.titre);
      return (
        <ul className={css.deux}>
          {f.lignes.flatMap((l, i) => [<li key={`q${i}`}>{l.question}</li>, <li key={`r${i}`}>{droite[i]}</li>])}
        </ul>
      );
    }
    case "bingo":
      return (
        <>
          {f.cases ? (
            <div className={css.bingo}>
              {f.cases.map((c, i) => (
                <div key={i} className={css.case}>
                  {c}
                </div>
              ))}
            </div>
          ) : null}
          <p className={css.consigne}>{t("indices")}</p>
          <ol className={css.lignes}>
            {f.lignes.map((l, i) => (
              <li key={i}>{l.question}</li>
            ))}
          </ol>
        </>
      );
    case "enquete":
      return (
        <>
          <ol className={css.lignes}>
            {f.lignes.map((l, i) => (
              <li key={i}>{l.question}</li>
            ))}
          </ol>
          <p>{t("solution")}</p>
        </>
      );
    default:
      return (
        <>
          <ol className={css.lignes}>
            {f.lignes.map((l, i) => (
              <li key={i}>
                {f.modele === "lettres" ? `${l.question} ${melanger([...l.reponse], l.question).join(" ")}` : l.question === l.reponse ? null : l.question}
                {l.choix?.length ? (
                  <ul className={css.choix}>
                    {l.choix.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                ) : (
                  <div className={css.trait} />
                )}
              </li>
            ))}
          </ol>
          {f.grille ? <GrilleMots f={f} /> : null}
        </>
      );
  }
}

function GrilleMots({ f, montrer }: { f: FicheVue; montrer?: boolean }) {
  if (!f.grille) return null;
  const { grille, colonnes } = f.grille;
  const trouvees = new Set(montrer ? f.lignes.flatMap((l) => trouverMot(f.grille!, l.reponse) ?? []) : []);
  return (
    <div className={css.grille} style={{ gridTemplateColumns: `repeat(${colonnes}, 1cm)` }}>
      {[...grille].map((l, i) => (
        <span key={i} className={cx(css.lettre, trouvees.has(i) && css.trouvee)}>
          {l}
        </span>
      ))}
    </div>
  );
}

const PAR_PAGE = 8;
/** Une page de rectos, puis une page de versos en miroir : l'impression recto verso les met dos à dos. */
export function CartesRectoVerso({ fiche: f, gros }: { fiche: FicheVue; gros: boolean }) {
  const pages = Array.from({ length: Math.ceil(f.lignes.length / PAR_PAGE) }, (_, i) => {
    const l = f.lignes.slice(i * PAR_PAGE, (i + 1) * PAR_PAGE);
    return l.length % 2 ? [...l, { question: "", reponse: "" }] : l;
  });
  return (
    <>
      {pages.flatMap((l, p) => [
        <section key={`r${p}`} className={cx(css.cartes, gros && css.gros)}>
          {l.map((c, i) => (
            <div key={i} className={css.carte}>
              {c.question}
            </div>
          ))}
        </section>,
        <section key={`v${p}`} className={cx(css.cartes, gros && css.gros)}>
          {l.map((_, i) => (
            <div key={i} className={css.carte}>
              {l[i % 2 ? i - 1 : i + 1]?.reponse}
            </div>
          ))}
        </section>,
      ])}
    </>
  );
}
