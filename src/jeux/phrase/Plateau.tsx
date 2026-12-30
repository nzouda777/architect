import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import base from "@/ecrans/jeux/Monde/Monde.module.css";
import { cx } from "@/ui";
import css from "../Plateau.module.css";
import type { PropsPlateau } from "../plateau";
import type { VuePhrase } from "./regles";

export default function PlateauPhrase({ vue, envoyer, occupe, depart }: PropsPlateau) {
  const v = vue as VuePhrase;
  // Chaque phrase repart d'un pont vide.
  return <Pont key={v.rang} v={v} envoyer={envoyer} occupe={occupe} depart={v.rang === 0 ? (depart as number[] | undefined) : undefined} />;
}

function Pont({ v, envoyer, occupe, depart = [] }: { v: VuePhrase; depart?: number[] } & Pick<PropsPlateau, "envoyer" | "occupe">) {
  const t = useTranslations("jeux");
  const [poses, setPoses] = useState<number[]>(depart);
  const reserve = useRef<HTMLDivElement>(null);
  const traverser = useRef<HTMLButtonElement>(null);
  const bouge = useRef(false);
  // Le mot touché change de place : le clavier passe au mot suivant de la réserve, puis à « Traverser ».
  useEffect(() => {
    if (!bouge.current) return;
    bouge.current = false;
    (reserve.current?.querySelector("button") ?? traverser.current)?.focus({ preventScroll: true });
  }, [poses]);
  const changer = (suite: number[]) => {
    bouge.current = true;
    setPoses(suite);
  };
  return (
    <div className={base.phrase}>
      <div role="group" aria-label={t("Partie.posee")} className={base.pont}>
        {poses.map((n) => (
          <button key={n} type="button" onClick={() => changer(poses.filter((x) => x !== n))} aria-label={t("Partie.pose", { mot: v.mots[n]! })} className={cx(base.motPose, css.mot)}>
            {v.mots[n]}
          </button>
        ))}
      </div>
      <div ref={reserve} role="group" aria-label={t("Partie.phrase", { rang: v.rang + 1, total: v.total })} className={base.reserve}>
        {v.mots.map((mot, n) =>
          poses.includes(n) ? null : (
            <button key={n} type="button" onClick={() => changer([...poses, n])} className={cx(base.motLibre, css.mot)}>
              {mot}
            </button>
          ),
        )}
      </div>
      <button ref={traverser} type="button" onClick={() => envoyer({ mots: poses.map((n) => v.mots[n]!) })} data-envoi={occupe || undefined} className={base.traverser}>
        {t("Monde.traverser")}
      </button>
    </div>
  );
}
