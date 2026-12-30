import { useTranslations } from "next-intl";
import base from "@/ecrans/jeux/Monde/Monde.module.css";
import { cx } from "@/ui";
import css from "../Plateau.module.css";
import type { PropsPlateau } from "../plateau";
import type { VueTri } from "./regles";

export default function PlateauTri({ vue, envoyer, geste, occupe }: PropsPlateau) {
  const t = useTranslations("jeux.Partie");
  const v = vue as VueTri;
  return (
    <div className={base.tri}>
      <div aria-live="polite" className={cx(base.produit, css.produit)} data-long={(v.produit?.length ?? 0) > 14 || undefined} data-lire="">
        {v.produit}
      </div>
      <div className={cx(base.etals, css.etals)} style={{ gridTemplateColumns: `repeat(${v.etals.length}, minmax(0, 1fr))` }}>
        {v.etals.map(({ nom, produits }) => (
          <button key={nom} type="button" onClick={() => envoyer({ etal: nom })} aria-label={t("etal", { etal: nom, nombre: produits.length })} data-envoi={(occupe && geste?.etal === nom) || undefined} className={cx(base.etal, css.etal)}>
            <span data-long={nom.length > 9 || undefined} className={cx(base.nomEtal, css.nomEtal)}>{nom}</span>
            <span className={cx(base.panier, css.panier)}>
              {produits.map((p) => (
                <span key={p} className={cx(base.range, css.arrive)}>
                  {p}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
