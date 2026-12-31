import { useTranslations } from "next-intl";
import { cx } from "@/ui/cx";
import { composer, type Bloc, type Dire, type Feuille } from "./composition";
import type { FicheVue, OptionsFiche } from "./contrats";
import css from "./Fiche.module.css";

/** Le jeu sur papier, feuille par feuille. Le contenu vient de `composition.ts`, comme les fichiers Word et PDF. */
export function Fiche({ fiche: f, options: o }: { fiche: FicheVue; options: OptionsFiche }) {
  const t = useTranslations("prof-b.fiche");
  const dire: Dire = (cle, valeurs) => t(cle, valeurs as never);
  return composer(f, o, dire).map((feuille, i) => <UneFeuille key={i} f={feuille} gros={o.gros} dire={dire} />);
}

function UneFeuille({ f, gros, dire }: { f: Feuille; gros: boolean; dire: Dire }) {
  const [premier] = f.blocs;
  if (premier?.genre === "cartes") return <Cartes cases={premier.cases} gros={gros} />;
  return (
    <section className={cx(css.feuille, gros && css.gros)}>
      {f.role === "eleve" ? (
        <div className={css.haut}>
          <span>{dire("prenom")}</span>
          <span>{dire("date")}</span>
        </div>
      ) : null}
      <h2 className={css.titre}>{f.titre}</h2>
      {f.niveau ? <p className={css.niveau}>{f.niveau}</p> : null}
      {f.consigne ? <p className={css.consigne}>{f.consigne}</p> : null}
      {f.blocs.map((b, i) => (
        <UnBloc key={i} b={b} />
      ))}
    </section>
  );
}

function UnBloc({ b }: { b: Bloc }) {
  switch (b.genre) {
    case "texte":
      return <p className={css.consigne}>{b.texte}</p>;
    case "encadre":
      return (
        <p className={css.banque}>
          <strong>{b.titre} :</strong> {b.texte}
        </p>
      );
    case "questions":
      return (
        <ol className={css.lignes}>
          {b.lignes.map((l, i) => (
            <li key={i}>
              {l.texte}
              {l.aide ? <div>{l.aide}</div> : null}
              {l.choix?.length ? (
                <ul className={css.choix}>
                  {l.choix.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              ) : l.trait ? (
                <div className={css.trait} />
              ) : null}
            </li>
          ))}
        </ol>
      );
    case "reponses":
      return (
        <ol className={css.lignes}>
          {b.lignes.map((l, i) => (
            <li key={i}>
              {l.texte ? `${l.texte} ` : null}
              <strong>{l.reponse}</strong>
              {l.detail ? <div>{l.detail}</div> : null}
            </li>
          ))}
        </ol>
      );
    case "tableau":
      return (
        <table className={css.tableau}>
          <thead>
            <tr>
              {b.entetes.map((e, i) => (
                <th key={i} scope="col" style={{ width: `${((b.parts[i] ?? 1) * 100) / b.parts.reduce((s, n) => s + n, 0)}%` }}>
                  {e}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.lignes.map((l, i) => (
              <tr key={i}>
                {l.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "relier":
      return <ul className={css.deux}>{b.lignes.flatMap(([a, z], i) => [<li key={`a${i}`}>{a}</li>, <li key={`z${i}`}>{z}</li>])}</ul>;
    case "grille":
      return b.lettres ? (
        <div className={css.grille} style={{ gridTemplateColumns: `repeat(${b.colonnes}, 1cm)` }}>
          {b.cases.map((l, i) => (
            <span key={i} className={cx(css.lettre, b.fortes?.has(i) && css.trouvee)}>
              {l}
            </span>
          ))}
        </div>
      ) : (
        <div className={css.bingo}>
          {b.cases.map((c, i) => (
            <div key={i} className={css.case}>
              {c}
            </div>
          ))}
        </div>
      );
    case "cartes":
      return <Cartes cases={b.cases} gros={false} />;
  }
}

const Cartes = ({ cases, gros }: { cases: readonly string[]; gros: boolean }) => (
  <section className={cx(css.cartes, gros && css.gros)}>
    {cases.map((c, i) => (
      <div key={i} className={css.carte}>
        {c}
      </div>
    ))}
  </section>
);

/** Une page de rectos, puis une page de versos en miroir : l'impression recto verso les met dos à dos. N'importe quel jeu en fait des cartes. */
export const CartesRectoVerso = ({ fiche, gros }: { fiche: FicheVue; gros: boolean }) => <Fiche fiche={{ ...fiche, modele: "cartes" }} options={{ corrige: true, gros, niveaux: false }} />;
