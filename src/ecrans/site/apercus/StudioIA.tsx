import { route } from "@/routes";
import { Aller, CoqueEspace, cx, Rang, Texte } from "@/ui";
import { useApercu } from "./textes";
import css from "./apercus.module.css";

export function StudioIA() {
  const { StudioIA: a, comptes } = useApercu();
  return (
    <CoqueEspace espace="enseignant" actif="CoursIA" classe="exemple" utilisateur={comptes.enseignant} className={cx(css.fondBlanc, css.haut900)} classeContenu={css.large}>
      <Rang repartir="entre">
        <h1 className={css.titre34}>{a.titre}</h1>
        <Aller href={route("CoursIA")} className={css.lienDroite}>
          {a.cours}
        </Aller>
        <Aller href={route("Studio")} className={css.lienCadre}>
          {a.sansIA}
        </Aller>
      </Rang>
      <ol className={css.etapes}>
        {a.etapes.map((e, i) => (
          <li key={e} className={cx(css.etape, i === a.etapes.length - 1 && css.etapeActuelle)}>
            {e}
          </li>
        ))}
      </ol>
      <div className={css.blocs28}>
        <div className={css.relecture}>
          <h2 className={css.titre24}>{a.relire}</h2>
          <Texte>{a.consigne}</Texte>
          {a.lignes.map((l) => (
            <div key={l.mot} className={css.ligneRelue}>
              <input type="text" aria-label={a.element} defaultValue={l.mot} className={css.motRelu} />
              <select aria-label={a.reponse} defaultValue={l.reponse} className={css.reponseRelue}>
                {a.reponses.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <button type="button" aria-pressed={l.valide} className={cx(css.valider, l.valide && css.valide)}>
                {l.valide ? a.valide : a.valider}
              </button>
            </div>
          ))}
        </div>
        <div className={css.vueEleve}>
          <h2 className={css.titre24}>{a.voit}</h2>
          <div className={css.jeuTri}>
            <strong className={css.jeuTitre}>{a.jeu}</strong>
            <div className={css.jeuMot}>{a.lignes[0]?.mot}</div>
            <div className={css.jeuEtals}>
              {a.reponses.map((r) => (
                <div key={r} className={css.jeuEtal}>
                  {r}
                </div>
              ))}
            </div>
          </div>
          <p className={css.reste}>{a.reste}</p>
          <Aller href={route("SitJeux")} className={css.gras}>
            {a.ouvrir}
          </Aller>
        </div>
      </div>
      <div className={css.bas}>
        <button type="button" className={css.precedente}>
          {a.precedente}
        </button>
        <button type="button" disabled className={css.publier}>
          {a.publier}
        </button>
      </div>
    </CoqueEspace>
  );
}
