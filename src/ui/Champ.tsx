import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cx } from "./cx";
import s from "./Champ.module.css";

type Commun = {
  etiquette: ReactNode;
  /** Message en clair. Le champ passe en erreur et le message est annoncé. */
  erreur?: string;
  /** Placement du champ entier dans son parent, par exemple `flex`. */
  className?: string;
};

function Cadre({ etiquette, erreur, className, idErreur, children }: Commun & { idErreur: string; children: ReactNode }) {
  const champ = (
    <label className={cx(s.etiquette, !erreur && className)}>
      {etiquette}
      {children}
    </label>
  );
  if (!erreur) return champ;
  return (
    <div className={className}>
      {champ}
      <p id={idErreur} role="alert" className={s.erreur}>
        {erreur}
      </p>
    </div>
  );
}

const etat = (erreur: string | undefined, id: string) => (erreur ? { "aria-invalid": true, "aria-describedby": id } : {});

export function Champ({ etiquette, erreur, className, type = "text", ...reste }: Commun & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Cadre etiquette={etiquette} erreur={erreur} className={className} idErreur={id}>
      <input type={type} className={s.saisie} {...etat(erreur, id)} {...reste} />
    </Cadre>
  );
}

/** Liste déroulante. Passe des `<option>`. */
export function Liste({ etiquette, erreur, className, ...reste }: Commun & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Cadre etiquette={etiquette} erreur={erreur} className={className} idErreur={id}>
      <select className={s.saisie} {...etat(erreur, id)} {...reste} />
    </Cadre>
  );
}

export function ZoneTexte({
  etiquette,
  erreur,
  hauteur = 110,
  className,
  ...reste
}: Commun & { hauteur?: 80 | 90 | 110 | 130 | 150 } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Cadre etiquette={etiquette} erreur={erreur} className={className} idErreur={id}>
      <textarea className={cx(s.saisie, s.zone, s[`h${hauteur}`])} {...etat(erreur, id)} {...reste} />
    </Cadre>
  );
}
