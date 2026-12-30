import { route } from "@/routes";
import { Aller, CoqueEspace, cx, Icone, Rang } from "@/ui";
import { useApercu } from "./textes";
import css from "./apercus.module.css";

export function Studio() {
  const { Studio: a, comptes } = useApercu();
  return (
    <CoqueEspace espace="enseignant" actif="Studio" classe="exemple" utilisateur={comptes.enseignant} className={cx(css.fondBlanc, css.haut780)} classeContenu={css.large}>
      <Rang repartir="entre">
        <div>
          <h1 className={css.titre34}>{a.titre}</h1>
          <p className={css.sous6}>{a.texte}</p>
        </div>
        <Aller href={route("StudioIA")} className={css.lienCadre}>
          {a.avecIA}
        </Aller>
      </Rang>
      <div role="group" aria-label={a.modele} className={css.modeles}>
        {a.modeles.map((m, i) => (
          <button key={m} type="button" aria-pressed={i === 0} className={cx(css.modele, i === 0 && css.choisi)}>
            {m}
          </button>
        ))}
      </div>
      <div className={css.blocs32}>
        <section className={css.edition}>
          <label className={css.titreJeu}>
            {a.titreDuJeu}
            <input type="text" defaultValue={a.jeu} className={css.saisieTitre} />
          </label>
          <h2 className={css.titre20}>{a.mots}</h2>
          {a.lignes.map((l) => (
            <div key={l.mot} className={css.paire}>
              <input type="text" aria-label={a.mot} defaultValue={l.mot} className={css.saisieMot} />
              <input type="text" aria-label={a.indice} defaultValue={l.indice} className={css.saisieIndice} />
              <button type="button" aria-label={`${a.supprimer} ${l.mot}`} className={css.supprimer}>
                <Icone nom="croixLarge" taille={18} trait={2.4} />
              </button>
            </div>
          ))}
          <button type="button" className={css.ajouterMot}>
            {a.ajouter}
          </button>
        </section>
        <section className={css.rendu}>
          <div className={css.planche}>
            <strong className={css.plancheTitre}>{a.jeu}</strong>
            <p className={css.plancheConsigne}>{a.consigne}</p>
            <div className={css.tuiles}>
              {a.tuiles.map((t, i) => (
                <div key={t} className={cx(css.tuile, i % 2 === 0 && css.tuileMot)}>
                  {t}
                </div>
              ))}
            </div>
          </div>
          <div className={css.deuxBoutons}>
            <button type="button" className={css.donner}>
              {a.donner}
            </button>
            <button type="button" className={css.imprimer}>
              {a.imprimer}
            </button>
          </div>
          <p className={css.place24} />
        </section>
      </div>
    </CoqueEspace>
  );
}
