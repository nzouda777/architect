import { CoqueEspace, cx, Texte } from "@/ui";
import { useApercu } from "./textes";
import css from "./apercus.module.css";

export function Ressource() {
  const { Ressource: a, comptes } = useApercu();
  return (
    <CoqueEspace espace="enseignant" actif="PrfBiblio" classe="exemple" utilisateur={comptes.enseignant} className={cx(css.fondBlanc, css.haut750)} classeContenu={css.cote}>
      <section className={css.papier}>
        <div className={css.papierHaut}>
          <span>{a.cliquez}</span>
          <span>{a.page}</span>
        </div>
        <article className={css.feuille}>
          <div className={css.nomDate}>
            <span>{a.nom}</span>
            <span>{a.date}</span>
          </div>
          <h2 className={css.titreFeuille}>{a.arbre}</h2>
          <Texte taille={17}>
            <strong>1.</strong> {a.un}
          </Texte>
          <svg viewBox="0 0 500 270" role="img" aria-label={a.dessin} className={css.arbre}>
            <path d="M0 206H500" stroke="#141B3D" strokeWidth="2" />
            <path d="M170 206L178 110H212L220 206Z" fill="#C8401A" />
            <path d="M176 206C160 226 140 226 118 246M195 206V256M214 206C230 226 250 226 272 246" fill="none" stroke="#C8401A" strokeWidth="9" strokeLinecap="round" />
            <circle cx="195" cy="76" r="58" fill="#2F8F4E" />
            <circle cx="146" cy="96" r="40" fill="#2F8F4E" />
            <circle cx="244" cy="96" r="40" fill="#2F8F4E" />
            <path d="M330 74H490M330 164H490M330 250H490" stroke="#141B3D" strokeWidth="2" strokeDasharray="3 5" />
            <path d="M246 70L322 66M216 156H322M262 240L322 242" stroke="#141B3D" strokeWidth="2" />
          </svg>
          <Texte taille={17}>
            <strong>2.</strong> {a.deux}
          </Texte>
          <p className={css.motsFeuille}>{a.mots}</p>
        </article>
      </section>
      <aside aria-label={a.actions} className={css.emporter}>
        <div>
          <h1 className={css.titreFiche}>{a.titre}</h1>
          <p className={css.detailFiche}>{a.texte}</p>
        </div>
        <button type="button" className={css.donnerFiche}>
          {a.donner}
        </button>
        <div className={css.formats}>
          <h2 className={css.titreFormats}>{a.emporter}</h2>
          {a.formats.map((f) => (
            <button key={f.nom} type="button" className={css.format}>
              {f.nom}
              <br />
              <span>{f.texte}</span>
            </button>
          ))}
        </div>
        <div className={css.sequence}>
          <h2 className={css.titreSequence}>{a.sequence}</h2>
          <p className={css.sous6}>{a.sequenceTexte}</p>
        </div>
      </aside>
    </CoqueEspace>
  );
}
