import { useTranslations } from "next-intl";
import { useRef, useState, type KeyboardEvent } from "react";
import base from "@/ecrans/jeux/Monde/Monde.module.css";
import { cx, Texte } from "@/ui";
import css from "../Plateau.module.css";
import type { PropsPlateau } from "../plateau";
import type { VueMots } from "./regles";

/** Une seule case dans l'ordre de tabulation, les flèches font le reste : la grille ne prend pas soixante-quatre tabulations. */
export default function PlateauMots({ vue, envoyer, occupe, architect }: PropsPlateau) {
  const t = useTranslations("jeux");
  const v = vue as VueMots;
  const [depuis, setDepuis] = useState<number | null>(null);
  const [ici, setIci] = useState(0);
  const grille = useRef<HTMLDivElement>(null);
  const rangees = v.grille.length / v.colonnes;

  const toucher = (n: number) => {
    setIci(n);
    if (depuis === null) return setDepuis(n);
    // Toucher deux fois la même lettre annule.
    if (depuis !== n) {
      if (occupe) return;
      envoyer({ de: depuis, a: n });
    }
    setDepuis(null);
  };
  const clavier = (e: KeyboardEvent) => {
    const [x, y] = [ici % v.colonnes, Math.floor(ici / v.colonnes)];
    const vers: Record<string, number | undefined> = {
      ArrowRight: x < v.colonnes - 1 ? ici + 1 : undefined,
      ArrowLeft: x > 0 ? ici - 1 : undefined,
      ArrowDown: y < rangees - 1 ? ici + v.colonnes : undefined,
      ArrowUp: y > 0 ? ici - v.colonnes : undefined,
      Home: ici - x,
      End: ici - x + v.colonnes - 1,
    };
    if (e.key === "Escape") return setDepuis(null);
    if (!(e.key in vers)) return;
    e.preventDefault();
    const n = vers[e.key];
    if (n === undefined) return;
    setIci(n);
    grille.current?.querySelector<HTMLElement>(`[data-n="${n}"]`)?.focus();
  };
  return (
    <div className={base.mots}>
      <div ref={grille} role="grid" aria-label={t("Partie.grille")} onKeyDown={clavier} className={cx(base.grille, css.grille)} style={{ gridTemplateColumns: `repeat(${v.colonnes}, minmax(0, 1fr))` }} data-large={v.colonnes > 8 || undefined}>
        {Array.from({ length: rangees }, (_, y) => (
          <div key={y} role="row" className={css.rangee}>
            {[...v.grille.slice(y * v.colonnes, (y + 1) * v.colonnes)].map((lettre, x) => {
              const n = y * v.colonnes + x;
              const etat = depuis === n ? "depart" : v.theme.includes(n) ? "theme" : v.extra.includes(n) ? "bonus" : undefined;
              return (
                <button key={n} type="button" role="gridcell" data-n={n} tabIndex={n === ici ? 0 : -1} onClick={() => toucher(n)} aria-label={t("Partie.case", { lettre, ligne: y + 1, colonne: x + 1, etat: etat ?? "aucun" })} data-etat={etat} className={cx(base.lettre, css.lettre)}>
                  {lettre}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className={base.liste}>
        <h2 className={base.listeTitre}>{architect ? t("Monde.motsForet") : t("Partie.mots")}</h2>
        {v.mots.some((m) => m.indice !== null) ? (
          <ul className={css.indices}>
            {v.mots.map((m, i) => (
              <li key={i} className={css.indice}>
                <span>{m.indice}</span>
                {m.mot ? (
                  <span data-trouve={m.trouve || undefined} className={base.mot}>
                    {m.mot}
                  </span>
                ) : (
                  <button type="button" onClick={() => envoyer({ montrer: i })} className={css.montrer} aria-label={`${t("Partie.montrer")} : ${m.indice}`}>
                    {t("Partie.lettres", { nombre: m.lettres })}. {t("Partie.montrer")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className={base.listeMots}>
            {v.mots.map((m) => (
              <span key={m.mot} data-trouve={m.trouve || undefined} className={base.mot}>
                {m.mot}
              </span>
            ))}
          </div>
        )}
        {v.bonus ? <Texte taille={16}>{t("Partie.motsBonus", { nombre: v.bonus })}</Texte> : null}
        {v.peutFinir ? (
          <button type="button" onClick={() => envoyer({ finir: true })} className={base.continuer}>
            {t("Partie.terminer")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
