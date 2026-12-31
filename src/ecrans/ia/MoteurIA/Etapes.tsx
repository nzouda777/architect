import { useTranslations } from "next-intl";
import css from "./MoteurIA.module.css";

/** Les quatre étapes de l'analyse. `faites` vient de l'état vrai de la tâche, pas d'une minuterie. */
export function Etapes({ faites }: { faites: number }) {
  const t = useTranslations("ia.MoteurIA.form");
  return (
    <ol aria-live="polite" className={css.liste}>
      {([0, 1, 2, 3] as const).map((i) => (
        <li key={i} className={css.etape} style={{ background: faites > i ? "#D3F1E2" : "#EDF0FF" }}>
          <span className={css.pastille} style={{ background: faites > i ? "#1B6B3C" : "#AEB8E6" }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 8L7 12L13 4" />
            </svg>
          </span>
          <span>
            <strong className={css.bloc}>{t(`etapes.${i}.0`)}</strong>
            {t(`etapes.${i}.1`)}
          </span>
        </li>
      ))}
    </ol>
  );
}
