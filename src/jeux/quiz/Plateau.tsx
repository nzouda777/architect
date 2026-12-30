import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import base from "@/ecrans/jeux/Monde/Monde.module.css";
import { cx } from "@/ui";
import css from "../Plateau.module.css";
import type { PropsPlateau } from "../plateau";
import type { VueQuiz } from "./regles";

export default function PlateauQuiz({ vue, retour, geste, envoyer, tenu, continuer, occupe }: PropsPlateau) {
  const t = useTranslations("jeux");
  const v = vue as VueQuiz;
  const texte = useRef<HTMLDivElement>(null);
  const avant = useRef(v.rang);
  // « Continuer » disparaît : le clavier et le lecteur d'écran repartent de la nouvelle question.
  useEffect(() => {
    if (avant.current !== v.rang) texte.current?.focus();
    avant.current = v.rang;
  }, [v.rang]);
  const q = v.question;
  if (!q) return null;
  const etages = v.etages + (tenu ? 1 : 0);
  const essayes = q.eteints.length > 0;
  return (
    <div className={base.quiz}>
      <div className={base.questions}>
        <div ref={texte} tabIndex={-1} className={cx(base.question, css.question)} data-long={q.texte.length > 60 || undefined} data-lire="">
          {/* Le « ? » ne part jamais seul à la ligne. */}
          {q.texte.replace(/ (?=[?!:;»])/g, "\u00a0")}
        </div>
        {q.choix.map((c) => {
          const etat = tenu && geste?.choix === c ? "juste" : q.eteints.includes(c) ? "faux" : undefined;
          return (
            <button
              key={c}
              type="button"
              onClick={() => (tenu || etat ? undefined : envoyer({ choix: c }))}
              aria-disabled={tenu || etat !== undefined || undefined}
              aria-label={etat ? t(etat === "juste" ? "Partie.juste" : "Partie.essaye", { choix: c }) : undefined}
              data-etat={etat}
              data-envoi={(occupe && geste?.choix === c) || undefined}
              data-long={c.length > 24 || undefined}
              className={cx(base.reponse, css.choix)}
            >
              {c}
            </button>
          );
        })}
        {tenu || (essayes && retour?.ton !== "juste") ? (
          <button type="button" onClick={() => (tenu ? continuer() : envoyer({ passer: true }))} className={base.continuer}>
            {t("Monde.continuer")}
          </button>
        ) : null}
      </div>
      <div role="img" aria-label={t("Partie.tour", { etages, total: v.total })} className={base.tour} data-haute={v.total > 6 || undefined}>
        {Array.from({ length: v.total }, (_, k) => (
          <div key={k} data-pose={k < etages ? (k % 2 ? "pair" : "impair") : undefined} className={cx(base.etage, css.etage)} style={{ width: `${Math.max(28, 100 - k * (v.total > 6 ? 5 : 9))}%`, ...(v.total > 6 ? { height: Math.max(20, Math.floor(400 / v.total) - 4) } : {}) }}>
            <span className={base.fenetre} hidden={v.total > 6} />
            <span className={base.fenetre} hidden={v.total > 6} />
          </div>
        ))}
      </div>
    </div>
  );
}
