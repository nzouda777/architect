import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";
import s from "./Texte.module.css";

/** Style de titre, indépendant du niveau : page 30-40, eleve 32-46, vitrine 38-62, bloc 29-44, section 24, sous 19, courriel 30. */
export type StyleTitre = "page" | "eleve" | "vitrine" | "bloc" | "section" | "sous" | "courriel";
type TitreProps = HTMLAttributes<HTMLHeadingElement> & { niveau?: 1 | 2 | 3; aspect?: StyleTitre; children: ReactNode };

const DEFAUT = { 1: "page", 2: "section", 3: "sous" } as const;

export function Titre({ niveau = 1, aspect, className, ...reste }: TitreProps) {
  const Balise = `h${niveau}` as const;
  return <Balise className={cx(s.titre, s[aspect ?? DEFAUT[niveau]], className)} {...reste} />;
}

export type TailleTexte = 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21;
type TexteProps = HTMLAttributes<HTMLParagraphElement> & { taille?: TailleTexte; gris?: boolean; children: ReactNode };

/** Paragraphe sans marge. Sans `taille`, il hérite de celle du parent. */
export function Texte({ taille, gris, className, ...reste }: TexteProps) {
  return <p className={cx(s.texte, taille && s[`t${taille}`], gris && s.gris, className)} {...reste} />;
}

/** Titre de 17 px et détail gris, l'un sous l'autre. */
export function TitreDetail({ titre, detail }: { titre: ReactNode; detail?: ReactNode }) {
  return (
    <div className={s.couple}>
      <strong className={s.coupleTitre}>{titre}</strong>
      {detail ? <span className={s.gris}>{detail}</span> : null}
    </div>
  );
}
