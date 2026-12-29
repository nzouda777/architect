import { Aller, type AllerProps } from "./Aller";
import { cx } from "./cx";
import s from "./Lien.module.css";

/** Lien d'action de 44 px de haut, en gras. Dans une phrase, utilise plutôt `Aller`. */
export function Lien({ className, ...reste }: AllerProps) {
  return <Aller className={cx(s.lien, className)} {...reste} />;
}
