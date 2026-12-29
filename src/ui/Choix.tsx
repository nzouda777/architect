import type { ReactNode } from "react";
import { cx } from "./cx";
import { Icone } from "./Icone";
import s from "./Choix.module.css";

type Bascule = {
  actif: boolean;
  onChange: (actif: boolean) => void;
  disabled?: boolean;
  /** Envoyé avec le formulaire, « oui » ou « non ». */
  nom?: string;
};
const Cache = ({ nom, actif }: { nom?: string; actif: boolean }) => (nom ? <input type="hidden" name={nom} value={actif ? "oui" : "non"} /> : null);

/** Réglage activé ou désactivé, avec un trait au-dessus. */
export function Interrupteur({ titre, detail, actif, onChange, disabled, nom }: Bascule & { titre: ReactNode; detail?: ReactNode }) {
  return (
    <>
      <button type="button" role="switch" aria-checked={actif} disabled={disabled} onClick={() => onChange(!actif)} className={s.interrupteur}>
        <span className={s.interrupteurTexte}>
          <strong className={s.bloc}>{titre}</strong>
          {detail}
        </span>
        <span className={s.glissiere}>
          <span className={s.bille} />
        </span>
      </button>
      <Cache nom={nom} actif={actif} />
    </>
  );
}

/** Case à cocher. Dans l'application, une case d'accord est toujours vide au départ. */
export function Case({ actif, onChange, disabled, nom, children }: Bascule & { children: ReactNode }) {
  return (
    <>
      <button type="button" role="checkbox" aria-checked={actif} disabled={disabled} onClick={() => onChange(!actif)} className={s.case}>
        <span className={s.carre}>
          <Icone nom="cocheCase" taille={16} trait={4} couleur="#FFFFFF" />
        </span>
        <span>{children}</span>
      </button>
      <Cache nom={nom} actif={actif} />
    </>
  );
}

export type Option<V extends string> = { valeur: V; texte: ReactNode; detail?: ReactNode; disabled?: boolean };
type ChoixProps<V extends string> = {
  /** Lue par les lecteurs d'écran, non affichée. */
  etiquette: string;
  options: readonly Option<V>[];
  valeur: V;
  onChange: (valeur: V) => void;
  className?: string;
};

/**
 * Quelques options courtes côte à côte. `ton` : clair sur page claire, nuit sur ciel foncé,
 * vitrine pour le site public (boutons de 50 px, ou 48 px avec `petit`).
 */
export function ChoixSegmente<V extends string>({
  etiquette,
  options,
  valeur,
  onChange,
  ton = "clair",
  petit,
  className,
}: ChoixProps<V> & { ton?: "clair" | "nuit" | "vitrine"; petit?: boolean }) {
  return (
    <div role="group" aria-label={etiquette} className={cx(s.segments, s[ton], petit && s.petit, className)}>
      {options.map((o) => (
        <button key={o.valeur} type="button" aria-pressed={o.valeur === valeur} disabled={o.disabled} onClick={() => onChange(o.valeur)} className={s.segment}>
          {o.texte}
        </button>
      ))}
    </div>
  );
}

/** Options avec un titre et un détail. La grille se règle avec `min`. */
export function ChoixCartes<V extends string>({ etiquette, options, valeur, onChange, min = 210, className }: ChoixProps<V> & { min?: 130 | 170 | 180 | 190 | 200 | 210 | 280 }) {
  return (
    <div role="group" aria-label={etiquette} className={cx(s.cartes, s[`min${min}`], className)}>
      {options.map((o) => (
        <button key={o.valeur} type="button" aria-pressed={o.valeur === valeur} disabled={o.disabled} onClick={() => onChange(o.valeur)} className={s.carteChoix}>
          <strong className={s.carteTitre}>{o.texte}</strong>
          {o.detail}
        </button>
      ))}
    </div>
  );
}
