import type { ReactNode } from "react";
import { CielMontagnes, Logo } from "@/ui";
import css from "./PageSysteme.module.css";

/** Décor des deux pages système : adresse introuvable et panne. Aucune donnée, aucune lecture du serveur. */
export function PageSysteme({ children }: { children: ReactNode }) {
  return (
    <div className={css.page}>
      <CielMontagnes sommet={false} />
      <div className={css.logo}>
        <Logo taille="centre" />
      </div>
      <main className={css.contenu}>{children}</main>
    </div>
  );
}
