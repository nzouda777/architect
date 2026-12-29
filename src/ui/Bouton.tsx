import { useTranslations } from "next-intl";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Aller, type AllerProps } from "./Aller";
import { cx } from "./cx";
import s from "./Bouton.module.css";

/** p bleu, s blanc bordé, y jaune, d foncé, r danger, g bleu pâle. */
export type VarianteBouton = "p" | "s" | "y" | "d" | "r" | "g";

type Style = {
  variante?: VarianteBouton;
  /** 58 px de haut au lieu de 48. */
  grand?: boolean;
  /** Occupe toute la largeur (display: flex). */
  bloc?: boolean;
  className?: string;
  children: ReactNode;
};
type BoutonProps = Style & Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof Style> & { enCours?: boolean };
type BoutonLienProps = Style & Omit<AllerProps, keyof Style>;

const classes = ({ variante = "p", grand, bloc, className }: Omit<Style, "children">) =>
  cx(s.bouton, s[variante], grand && s.grand, bloc && s.bloc, className);

export function Bouton({ variante, grand, bloc, className, enCours, disabled, children, type = "button", ...reste }: BoutonProps) {
  const t = useTranslations("commun.etats");
  return (
    <button type={type} className={classes({ variante, grand, bloc, className })} disabled={disabled || enCours} aria-busy={enCours || undefined} {...reste}>
      {enCours ? (
        <>
          <span className={s.roue} aria-hidden="true" />
          {t("enCours")}
        </>
      ) : (
        children
      )}
    </button>
  );
}

/** Même apparence, pour aller à une autre page. */
export function BoutonLien({ variante, grand, bloc, className, ...reste }: BoutonLienProps) {
  return <Aller className={classes({ variante, grand, bloc, className })} {...reste} />;
}
