import { useTranslations } from "next-intl";
import base from "@/ecrans/jeux/Monde/Monde.module.css";
import { cx } from "@/ui";
import css from "../Plateau.module.css";
import type { PropsPlateau } from "../plateau";
import type { VuePaires } from "./regles";

export default function PlateauPaires({ vue, envoyer, geste, occupe }: PropsPlateau) {
  const t = useTranslations("jeux");
  const v = vue as VuePaires;
  return (
    <div className={base.paires}>
      {v.cartes.map((nom, n) => {
        const etat = v.gagnees.includes(n) ? "gagnee" : nom === null ? undefined : "ouverte";
        return (
          <button
            key={n}
            type="button"
            onClick={() => (etat === "gagnee" ? undefined : envoyer({ carte: n }, { file: true }))}
            aria-disabled={etat === "gagnee" || undefined}
            aria-label={nom === null ? t("Monde.carteCachee", { rang: n + 1 }) : etat === "gagnee" ? t("Partie.gagnee", { nom }) : nom}
            data-etat={etat}
            data-envoi={(occupe && geste?.carte === n) || undefined}
            data-long={(nom?.length ?? 0) > 10 || undefined}
            className={cx(base.cartePaire, css.carte)}
          >
            {nom ?? "?"}
          </button>
        );
      })}
    </div>
  );
}
