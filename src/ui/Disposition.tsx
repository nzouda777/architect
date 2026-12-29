import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import s from "./Disposition.module.css";

type Bloc = HTMLAttributes<HTMLDivElement>;

/** Rangée qui passe à la ligne, 14 px entre les éléments. */
export function Rang({
  aligner = "centre",
  repartir = "debut",
  uneLigne,
  className,
  ...reste
}: Bloc & { aligner?: "centre" | "bas"; repartir?: "debut" | "entre" | "centre"; uneLigne?: boolean }) {
  return <div className={cx(s.rang, s[`a-${aligner}`], s[`r-${repartir}`], uneLigne && s.uneLigne, className)} {...reste} />;
}

/** Colonne. */
export function Pile({ ecart = 14, className, ...reste }: Bloc & { ecart?: 0 | 2 | 4 | 14 | 18 | 20 }) {
  return <div className={cx(s.pile, s[`e${ecart}`], className)} {...reste} />;
}

/** Grille fluide : autant de colonnes que possible d'au moins `min` pixels. */
export function Grille({
  min,
  ecart = 16,
  className,
  ...reste
}: Bloc & { min: 180 | 190 | 200 | 210 | 240 | 260 | 280 | 300 | 380; ecart?: 12 | 16 | 20 }) {
  return <div className={cx(s.grille, s[`min${min}`], s[`e${ecart}`], className)} {...reste} />;
}

/** Contenu large à gauche, colonne étroite à droite, 18 px entre les deux. */
export function Colonnes({ large, etroite }: { large: ReactNode; etroite: ReactNode }) {
  return (
    <div className={s.colonnes}>
      <div className={s.large}>{large}</div>
      <div className={s.etroite}>{etroite}</div>
    </div>
  );
}

/** Ligne de liste : contenu à gauche, action ou état à droite, trait au-dessus sauf pour la première. */
export function Ligne({ premiere, droite, children, className }: { premiere?: boolean; droite?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx(s.ligne, premiere && s.premiere, className)}>
      <div className={s.ligneGauche}>{children}</div>
      {droite === undefined ? null : <div className={s.ligneDroite}>{droite}</div>}
    </div>
  );
}
