import { useTranslations } from "next-intl";
import arcade from "../Arcade.module.css";
import type { PropsPlateau } from "../plateau";
import css from "./Plateau.module.css";
import type { VueBingo } from "./regles";

export default function PlateauBingo({ vue, envoyer, geste, occupe }: PropsPlateau) {
  const t = useTranslations("jeux.Plateaux.bingo");
  const v = vue as VueBingo;
  const boule = v.boule ?? "";
  return (
    <div className={css.bingo}>
      <div className={css.tirage}>
        <div className={css.cage}>
          <div className={css.boule} data-long={boule.length > 50 ? "tres" : boule.length > 8 ? "oui" : undefined} data-lire="">
            <span className={css.rang}>{t("boule", { rang: v.fait + 1 })}</span>
            <strong className={css.texte}>{boule}</strong>
          </div>
        </div>
        <button type="button" onClick={() => envoyer({ absente: true })} className={arcade.blanc}>
          {t("absent")}
        </button>
        <div role="group" aria-label={t("sorties")} className={css.sorties}>
          {v.sorties.map((x, i) => (
            <span key={i} className={css.sortie}>
              {x}
            </span>
          ))}
        </div>
      </div>
      <div className={css.panneau}>
        <div role="group" aria-label={t("carte")} className={css.carte}>
          {v.carte.map((c, i) => (
            <button
              key={i}
              type="button"
              onClick={() => (c.coche ? undefined : envoyer({ coche: c.texte }))}
              aria-pressed={c.coche}
              aria-disabled={c.coche || undefined}
              data-coche={c.coche || undefined}
              data-long={c.texte.length > 4 || undefined}
              data-envoi={(occupe && geste?.coche === c.texte) || undefined}
              className={css.case}
            >
              {c.texte}
            </button>
          ))}
        </div>
        <p className={css.reste}>{t("reste", { nombre: v.reste })}</p>
      </div>
    </div>
  );
}
