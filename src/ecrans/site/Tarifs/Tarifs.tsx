import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { Appel, PageSite, Section, SectionFinale } from "../Vitrine";
import vitrine from "../Vitrine.module.css";
import { Estimateur, Offres } from "./interactif";
import css from "./Tarifs.module.css";

function Comparer() {
  const t = useTranslations("site.Tarifs");
  const colonnes: string[] = t.raw("colonnes");
  const rangees: { nom: string; cellules: string[] }[] = t.raw("rangees");
  return (
    <Section className={css.comparer}>
      <h2>{t("comparer")}</h2>
      <div className={css.defile} role="region" aria-label={t("comparer")} tabIndex={0}>
        <table className={css.tableau}>
          <thead>
            <tr>
              <th scope="col" className={css.colonneFonction}>
                {t("fonction")}
              </th>
              {colonnes.map((c) => (
                <th key={c} scope="col" className={css.colonne}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rangees.map((r) => (
              <tr key={r.nom}>
                <th scope="row" className={css.fonction}>
                  {r.nom}
                </th>
                {r.cellules.map((c, i) => (
                  <td key={i} className={css.cellule}>
                    {c || <span className={css.non}>{t("non")}</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

export function Tarifs() {
  const t = useTranslations("site.Tarifs");
  return (
    <PageSite recit>
      <Section fond="creme" className={css.tete}>
        <h1>{t("titre")}</h1>
        <p className={css.texte}>{t("texte")}</p>
        <Offres />
      </Section>
      <Comparer />
      <Section fond="lavande" className={css.estimateur}>
        <Estimateur />
      </Section>
      <SectionFinale titre={<h2 className={vitrine.finTitre}>{t("fin")}</h2>}>
        <Appel href={route("Inscription")}>{t("essayer")}</Appel>
      </SectionFinale>
    </PageSite>
  );
}
