import type { HTMLAttributes } from "react";
import { cx } from "./cx";
import s from "./Carte.module.css";

export type FondCarte = "blanc" | "creme" | "lac" | "gris" | "vert" | "info" | "bleu" | "nuit";
type Props = HTMLAttributes<HTMLElement> & {
  fond?: FondCarte;
  marge?: 18 | 24 | 28 | 32 | 34 | 44;
  /** Espace entre les enfants. */
  ecart?: 0 | 2 | 4 | 10 | 12 | 14 | 18 | 22 | 26;
};

/** Bloc de contenu, rayon 22 px. Pour la largeur (flex), passe une classe. */
export function Carte({ fond = "blanc", marge = 24, ecart = 14, className, ...reste }: Props) {
  return <section className={cx(s.carte, s[fond], s[`m${marge}`], s[`e${ecart}`], className)} {...reste} />;
}
