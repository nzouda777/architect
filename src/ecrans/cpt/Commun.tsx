import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Note } from "@/ui";
import css from "./commun.module.css";

export function Piege() {
  const t = useTranslations("cpt.commun");
  return (
    <div className={css.piege} aria-hidden="true">
      <input type="text" name="site_web" aria-label={t("piege")} tabIndex={-1} autoComplete="off" />
    </div>
  );
}

/** Message d'un refus, lu dès qu'il apparaît. */
export const Souci = ({ children }: { children: ReactNode }) => (children ? <Note ton="alerte" icone="attention" annonce>{children}</Note> : null);
