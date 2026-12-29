import type { ReactNode } from "react";
import { cx } from "./cx";
import { Icone, type NomIcone } from "./Icone";
import s from "./Etiquette.module.css";

export type Ton = "reussite" | "attente" | "alerte" | "neutre" | "info";

/** Petit état coloré : « Payé », « En attente »… Le mot porte le sens, jamais la couleur seule. */
export function Etiquette({ ton, children, className }: { ton: Ton; children: ReactNode; className?: string }) {
  return <span className={cx(s.etiquette, s[ton], className)}>{children}</span>;
}

const ICONES = { info: "bouclier", reussite: "coche", attente: "attention", alerte: "attention" } as const;

/** Encadré d'information avec icône. `annonce` le fait lire par les lecteurs d'écran quand il apparaît. */
export function Note({
  ton = "info",
  icone,
  annonce,
  children,
  className,
}: {
  ton?: Exclude<Ton, "neutre">;
  icone?: NomIcone;
  annonce?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx(s.note, s[ton], className)} role={annonce ? (ton === "alerte" ? "alert" : "status") : undefined}>
      <Icone nom={icone ?? ICONES[ton]} taille={22} />
      <div className={s.noteTexte}>{children}</div>
    </div>
  );
}
