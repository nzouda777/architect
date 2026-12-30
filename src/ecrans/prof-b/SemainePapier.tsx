import type { JourVue } from "./PrfPlan/PrfPlan";
import css from "./PrfPlan/PrfPlan.module.css";

/** La semaine sur une feuille : pour l'enseignant, et pour les parents sans Internet. */
export const SemainePapier = ({ titre, jours, vide }: { titre: string; jours: readonly JourVue[]; vide?: string }) => (
  <section>
    <h2 className={css.papierTitre}>{titre}</h2>
    <div className={css.papier}>
      {jours.map((j) => (
        <div key={j.iso} className={css.papierJour}>
          <strong>{j.nom}</strong>
          {j.cases.map((c) => (
            <p key={c.id}>
              <strong>{c.titre}</strong>
              <br />
              {c.detail}
            </p>
          ))}
          {!j.cases.length && vide ? <p>{vide}</p> : null}
        </div>
      ))}
    </div>
  </section>
);
