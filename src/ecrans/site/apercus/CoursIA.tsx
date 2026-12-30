import { CoqueEspace, cx } from "@/ui";
import { useApercu } from "./textes";
import css from "./apercus.module.css";

const SOMBRE = new Set(["#F6C445", "#8CCB9C", "#DDE1F3"]);

export function CoursIA() {
  const { CoursIA: a, comptes } = useApercu();
  return (
    <CoqueEspace espace="enseignant" actif="CoursIA" classe="exemple" utilisateur={comptes.enseignant} className={css.haut900} classeContenu={css.ia}>
      <div className={css.iaHaut}>
        <div>
          <h1 className={css.titre34}>{a.titre}</h1>
          <p className={css.sous6}>{a.texte}</p>
        </div>
        <strong className={css.quota}>{a.quota}</strong>
      </div>
      <div className={css.moteur}>
        <div className={css.listeCours}>
          <button type="button" aria-pressed="false" className={css.ajouterCours}>
            <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true" className={css.plus}>
              <path d="M13 4V22M4 13H22" />
            </svg>
            {a.ajouter}
          </button>
          <button type="button" aria-pressed="true" className={css.unCours}>
            <strong className={css.unCoursNom}>{a.cours}</strong>
            <span className={css.gris}>{a.matiere}</span>
            <strong className={css.unCoursEtat}>{a.valides}</strong>
          </button>
        </div>
        <section className={css.atelier}>
          <div className={css.atelierHaut}>
            <div className={css.atelierTitre}>
              <h2 className={css.titre27}>{a.cours}</h2>
              <p className={cx(css.sous4, css.gris)}>{a.lues}</p>
            </div>
            <button type="button" aria-expanded="false" className={css.discret}>
              {a.voir}
            </button>
          </div>
          <div className={css.blocs22}>
            <div className={css.possibles}>
              <h3 className={css.titre20bas}>{a.possibles}</h3>
              {a.jeux.map((j) => (
                <button key={j.nom} type="button" aria-pressed={j.etat === "choisi"} className={cx(css.possible, j.etat === "choisi" && css.choisi)}>
                  <span className={css.signe} style={{ background: j.fond, color: SOMBRE.has(j.fond) ? "#141B3D" : "#FFFFFF" }}>
                    {j.signe}
                  </span>
                  <span className={css.possibleTexte}>
                    <strong className={css.possibleNom}>{j.nom}</strong>
                    {j.avis}
                  </span>
                  {j.etat === "valide" ? (
                    <svg width="24" height="24" viewBox="0 0 24 24" role="img" aria-label={a.valide} className={css.fixe}>
                      <circle cx="12" cy="12" r="12" fill="#1B6B3C" />
                      <path d="M6 12L11 17L18 8" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : null}
                </button>
              ))}
            </div>
            <div className={css.contenuJeu}>
              <div>
                <h3 className={css.titre24}>{a.choisi}</h3>
                <p className={css.pourquoi}>{a.pourquoi}</p>
              </div>
              <div className={css.blocs18}>
                <div className={css.lignesIA}>
                  {a.lignes.map((l) => (
                    <div key={l.mot} className={css.ligneIA}>
                      <div className={css.ligneIAHaut}>
                        <textarea aria-label={a.contenu} rows={1} defaultValue={l.mot} className={css.motIA} />
                        <button type="button" aria-pressed="false" className={css.retirer}>
                          {a.retirer}
                        </button>
                      </div>
                      <p className={css.etalIA}>
                        <strong>{l.etal}</strong> <span className={css.gris}>{l.phrase}</span>
                      </p>
                    </div>
                  ))}
                  <button type="button" className={cx(css.discret, css.bleu)}>
                    {a.autre}
                  </button>
                </div>
                <div className={css.vueIA}>
                  <strong>{a.apercu}</strong>
                  <div className={css.ecranIA}>
                    <strong className={css.rangeIA}>{a.range}</strong>
                    <div className={css.glaceIA}>{a.lignes[0]?.mot}</div>
                    <div className={css.etalsIA}>
                      {a.etals.map((e) => (
                        <span key={e} className={css.unEtalIA}>
                          {e}
                        </span>
                      ))}
                    </div>
                  </div>
                  <button type="button" className={css.validerIA}>
                    {a.validerJeu}
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className={css.bilanIA}>
            <strong className={css.bilanTexte}>{a.bilan}</strong>
            <button type="button" className={cx(css.validerIA, css.jaune)}>
              {a.donner}
            </button>
          </div>
        </section>
      </div>
    </CoqueEspace>
  );
}
