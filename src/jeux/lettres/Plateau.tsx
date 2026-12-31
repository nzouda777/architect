import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { cx } from "@/ui";
import arcade from "../Arcade.module.css";
import { sansAccents } from "../contenu/modeles";
import type { PropsPlateau } from "../plateau";
import css from "./Plateau.module.css";
import type { VueLettres } from "./regles";

/** Les tuiles à prendre pour écrire ce début de mot. */
function tuilesDe(debut: string, tuiles: readonly string[]): number[] {
  const prises: number[] = [];
  for (const l of debut) prises.push(tuiles.findIndex((x, i) => x === l && !prises.includes(i)));
  return prises;
}

export default function PlateauLettres({ vue, envoyer, occupe, tenu, continuer, depart }: PropsPlateau) {
  const t = useTranslations("jeux.Plateaux.lettres");
  const v = vue as VueLettres;
  const [lue, setLue] = useState(vue);
  const [posees, setPosees] = useState<number[]>(() => (depart as number[] | undefined) ?? tuilesDe(v.debut, v.tuiles));
  // Le serveur a corrigé : seules les premières lettres justes restent. Un mot fini garde les siennes jusqu'à « Mot suivant ».
  if (lue !== vue) {
    setLue(vue);
    setPosees(tuilesDe(v.debut, v.tuiles));
  }
  const indice = useRef<HTMLDivElement>(null);
  const avant = useRef(v.fait);
  useEffect(() => {
    if (avant.current !== v.fait) indice.current?.focus({ preventScroll: true });
    avant.current = v.fait;
  }, [v.fait]);

  const ferme = tenu || occupe;
  // Un mot fini avec de l'aide : la dernière lettre est la seule tuile qui reste.
  const montrees = tenu ? [...posees, ...v.tuiles.map((_, n) => n).filter((n) => !posees.includes(n))] : posees;
  const ecrire = (l: readonly number[]) => l.map((n) => v.tuiles[n]!).join("");
  function poser(n: number) {
    if (ferme || posees.includes(n) || posees.length >= v.tuiles.length) return;
    const suite = [...posees, n];
    setPosees(suite);
    if (suite.length === v.tuiles.length) envoyer({ mot: ecrire(suite) });
  }
  const retirer = (rang: number) => (ferme || rang >= posees.length ? undefined : setPosees(posees.slice(0, rang)));
  /** Avec un vrai clavier, on peut aussi taper le mot. */
  function clavier(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Backspace") return retirer(posees.length - 1);
    if ([...e.key].length !== 1 || !/\p{L}/u.test(e.key)) return;
    const libre = (egale: (l: string) => boolean) => v.tuiles.findIndex((l, i) => !posees.includes(i) && egale(l));
    const exacte = libre((l) => l === e.key.toLocaleUpperCase("fr-CA"));
    const n = exacte >= 0 ? exacte : libre((l) => sansAccents(l) === sansAccents(e.key));
    if (n >= 0) poser(n);
  }
  return (
    <div onKeyDown={clavier} className={css.atelier}>
      <div ref={indice} tabIndex={-1} data-long={(v.indice?.length ?? 0) > 60 || undefined} data-lire="" className={cx(css.indice, arcade.cible)}>
        {v.indice}
      </div>
      <div role="group" aria-label={t("mot")} data-long={v.tuiles.length > 9 || undefined} className={css.mot}>
        {v.tuiles.map((_, rang) => {
          const n = montrees[rang];
          const lettre = n === undefined ? "" : v.tuiles[n]!;
          return (
            <button key={rang} type="button" onClick={() => retirer(rang)} aria-disabled={tenu || !lettre || undefined} aria-label={lettre ? (tenu ? lettre : t("retirer", { lettre })) : t("vide", { rang: rang + 1 })} data-pleine={lettre ? "" : undefined} data-juste={tenu || undefined} className={css.case}>
              {lettre}
            </button>
          );
        })}
      </div>
      <div className={css.tuiles}>
        {v.tuiles.map((lettre, n) => {
          const posee = montrees.includes(n);
          return (
            <span key={`${v.fait}-${n}`} className={css.tuile}>
              <span className={css.fil} />
              <button type="button" onClick={() => poser(n)} aria-disabled={posee || undefined} aria-label={t("lettre", { lettre, posee: posee ? "oui" : "non" })} className={css.lettre}>
                {lettre}
              </button>
            </span>
          );
        })}
      </div>
      <div className={css.actions}>
        <button type="button" onClick={() => (ferme ? undefined : envoyer({ aide: ecrire(posees) }))} aria-disabled={tenu || undefined} className={arcade.blanc}>
          {t("aide")}
        </button>
        {tenu ? (
          <button type="button" onClick={continuer} className={arcade.fort}>
            {t(v.fait + 1 >= v.total ? "finir" : "suivant")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
