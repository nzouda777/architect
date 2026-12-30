import { route } from "@/routes";
import { Aller, CoqueEspace, cx, Rang } from "@/ui";
import { useApercu } from "./textes";
import css from "./apercus.module.css";

const ton = (note: number) => (note < 50 ? css.sous50 : note < 75 ? css.sous75 : css.acquis);

export function Suivi() {
  const { Suivi: a, comptes } = useApercu();
  const premier = a.eleves[0];
  return (
    <CoqueEspace espace="enseignant" actif="Suivi" classe="exemple" utilisateur={comptes.enseignant} className={cx(css.fondBlanc, css.haut880)} classeContenu={css.large36}>
      <Rang aligner="bas" repartir="entre">
        <div>
          <h1 className={css.titre34}>{a.titre}</h1>
          <p className={css.sous6}>{a.texte}</p>
        </div>
        <div role="group" aria-label={a.ordre} className={css.ordre}>
          <button type="button" aria-pressed="true" className={cx(css.ordreChoix, css.choisi)}>
            {a.aider}
          </button>
          <button type="button" aria-pressed="false" className={css.ordreChoix}>
            {a.parNom}
          </button>
        </div>
      </Rang>
      <div className={css.blocs28}>
        <section className={css.notes}>
          <table className={css.tableau}>
            <thead>
              <tr>
                {a.colonnes.map((c) => (
                  <th key={c} scope="col">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {a.eleves.map((e) => (
                <tr key={e.nom}>
                  <th scope="row">
                    <button type="button" aria-pressed={e === premier} className={cx(css.eleve, e === premier && css.choisi)}>
                      {e.nom}
                    </button>
                  </th>
                  {e.notes.map((n, i) => (
                    <td key={i} className={ton(n)}>
                      {`${n} %`}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className={css.legende}>
            {([["sous50", a.moins], ["sous75", a.cours], ["acquis", a.acquis]] as const).map(([classe, texte]) => (
              <span key={classe} className={css.legendeMot}>
                <span className={cx(css.pastille, css[classe])} />
                {texte}
              </span>
            ))}
          </div>
          <div className={css.conseil}>
            <p className={css.conseilTexte}>
              <strong>{a.trois}</strong> {a.groupe}
            </p>
            <button type="button" className={css.creerGroupe}>
              {a.creer}
            </button>
          </div>
        </section>
        <aside className={css.fiche}>
          <div>
            <h2 className={css.titre28}>{premier?.nom}</h2>
            <p className={css.sous4}>{a.derniere}</p>
          </div>
          <div>
            <strong>{a.score}</strong>
            <div role="img" aria-label={a.scoreTexte} className={css.scores}>
              {a.scores.map((n, i) => (
                <div key={i} className={css.score}>
                  {n}
                  <div className={css.scoreBarre} style={{ height: n }} />
                </div>
              ))}
            </div>
          </div>
          <div>
            <strong>{a.bloque}</strong>
            <p className={css.sous4}>{a.erreur}</p>
          </div>
          <div>
            <strong>{a.derniers}</strong>
            {a.jeux.map((j) => (
              <div key={j.nom} className={css.partie}>
                <span>{j.nom}</span>
                <strong>{j.points}</strong>
              </div>
            ))}
          </div>
          <div className={css.actions}>
            <button type="button" className={css.adapte}>
              {a.adapte}
            </button>
            <button type="button" className={css.ecrire}>
              {a.message}
            </button>
            <Aller href={route("SitEnseignants")} className={css.complete}>
              {a.fiche}
            </Aller>
          </div>
          <p className={css.place44} />
        </aside>
      </div>
    </CoqueEspace>
  );
}
