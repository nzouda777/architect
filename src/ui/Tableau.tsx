import type { ReactNode } from "react";
import { cx } from "./cx";
import s from "./Tableau.module.css";

/**
 * Tableau de données. Il défile seul sur le côté quand l'écran est étroit.
 * Les enfants sont des `<tr>` : première cellule en `<th scope="row">`, les autres en `<td>`.
 * Un en-tête peut être vide ("") si la colonne ne contient que des actions.
 */
export function Tableau({ entetes, min = 560, legende, children }: { entetes: readonly string[]; min?: 560 | 600 | 820; legende: string; children: ReactNode }) {
  return (
    <div className={s.defile} role="region" aria-label={legende} tabIndex={0}>
      <table className={cx(s.tableau, s[`min${min}`])}>
        <thead>
          <tr>
            {entetes.map((e, i) => (
              <th key={i} scope="col">
                {e}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
