import type { ReactNode } from "react";
import { Texte, Titre } from "@/ui";
import css from "./commun.module.css";

/** Titre d'un écran d'élève, lu à voix haute si l'élève l'a demandé. */
export const Entete = ({ titre, children }: { titre: ReactNode; children?: ReactNode }) => (
  <div className={css.entete} data-lire="">
    <Titre aspect="eleve">{titre}</Titre>
    {children ? <Texte taille={19}>{children}</Texte> : null}
  </div>
);
