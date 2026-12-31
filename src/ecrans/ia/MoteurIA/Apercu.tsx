import { useTranslations } from "next-intl";
import type { TypeJeu } from "../contrats";
import { mini, type LigneMini } from "../dessins";
import css from "./MoteurIA.module.css";

/** Le tableau de l'aperçu élève. */
export function Apercu({ type, lignes, etals }: { type: TypeJeu; lignes: readonly LigneMini[]; etals: readonly string[] }) {
  const t = useTranslations("ia.MoteurIA.apercus");
  const m = mini(type, lignes, etals, { cache: t("cache"), oublie: t("oublie"), hesite: t("hesite"), trouve: t("trouve") });
  return (
    <div className={css.tableau} style={{ background: m.fond, color: m.encre }}>
      <strong className={css.consigne}>{!lignes[0] ? t("aucune") : type === "lettres" ? lignes[0].b : t(type)}</strong>
      {m.grand ? <div className={css.grand}>{m.grand}</div> : null}
      <div className={css.tuiles} style={{ gridTemplateColumns: `repeat(${m.colonnes}, minmax(0, 1fr))`, gap: m.ecart }}>
        {m.tuiles.map((x, i) => (
          <span key={i} className={css.tuile} style={{ minHeight: m.hauteur, border: x.bord ?? 0, borderRadius: m.rayon, background: x.fond, color: x.encre, font: `700 ${m.taille}/1.15 Gabarito, sans-serif` }}>
            {x.t}
          </span>
        ))}
      </div>
    </div>
  );
}
