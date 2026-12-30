import type { ReactNode } from "react";
import { cx } from "./cx";
import s from "./Mesures.module.css";

/** Un chiffre, son nom et un détail. `attention` le met sur fond jaune. */
export function Statistique({ nom, valeur, detail, attention }: { nom: ReactNode; valeur: ReactNode; detail?: ReactNode; attention?: boolean }) {
  return (
    <div className={cx(s.stat, attention && s.attention)}>
      <span>{nom}</span>
      <strong className={s.valeur}>{valeur}</strong>
      {detail ? <span className={s.detail}>{detail}</span> : null}
    </div>
  );
}

/** Barre de progrès, de 0 à 100. `epaisse` : 16 px au lieu de 12 (FamBilan, EcoRapport). Sans `etiquette`, elle est décorative : le chiffre est écrit à côté. */
export function Barre({ valeur, couleur = "bleu", epaisse, etiquette }: { valeur: number; couleur?: "bleu" | "vert" | "ambre"; epaisse?: boolean; etiquette?: string }) {
  const v = Math.min(100, Math.max(0, valeur));
  const role = etiquette ? { role: "progressbar", "aria-label": etiquette, "aria-valuenow": v, "aria-valuemin": 0, "aria-valuemax": 100 } : { "aria-hidden": true };
  return (
    <span className={cx(s.barre, epaisse && s.epaisse)} {...role}>
      <span className={cx(s.plein, s[couleur])} style={{ width: `${v}%` }} />
    </span>
  );
}

/** Étapes d'un parcours. `actuelle` commence à 0. */
export function Etapes({ etiquette, etapes, actuelle }: { etiquette: string; etapes: readonly string[]; actuelle: number }) {
  return (
    <ol aria-label={etiquette} className={s.etapes}>
      {etapes.map((e, i) => (
        <li key={e} aria-current={i === actuelle ? "step" : undefined} className={cx(s.etape, i < actuelle && s.faite, i === actuelle && s.actuelle)}>
          {e}
        </li>
      ))}
    </ol>
  );
}

/** Roue d'attente, avec un texte lu par les lecteurs d'écran. */
export function Attente({ texte }: { texte: string }) {
  return (
    <span role="status" aria-label={texte} className={s.attente}>
      <svg className={s.roue} width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
        <circle cx="48" cy="48" r="40" fill="none" stroke="#CBD4FF" strokeWidth="12" />
        <path d="M48 8A40 40 0 0 1 88 48" fill="none" stroke="#2340C8" strokeWidth="12" strokeLinecap="round" />
      </svg>
    </span>
  );
}
