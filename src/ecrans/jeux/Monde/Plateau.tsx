import { useTranslations } from "next-intl";
import { Texte } from "@/ui";
import { jeu, type Mots, type Paires, type Phrases, type Quiz, type Tri } from "./demonstration";
import { casesTrouvees, continuer, poser, ranger, repondre, retirer, retourner, toucherLettre, traverser, type Partie } from "./partie";
import css from "./Monde.module.css";

type Props<J> = { g: J; partie: Partie; changer: (p: Partie) => void };

function PlateauQuiz({ g, partie: p, changer }: Props<Quiz>) {
  const t = useTranslations("jeux.Monde");
  const q = g.questions[p.rang];
  if (!q) return null;
  const etat = (k: number) => (p.choix === null ? undefined : k === q.juste ? "juste" : k === p.choix ? "faux" : undefined);
  return (
    <div className={css.quiz}>
      <div className={css.questions}>
        <div className={css.question}>{q.texte}</div>
        {q.choix.map((texte, k) => (
          <button key={texte} type="button" onClick={() => changer(repondre(p, g, k))} data-etat={etat(k)} className={css.reponse}>
            {texte}
          </button>
        ))}
        {p.choix !== null ? (
          <button type="button" onClick={() => changer(continuer(p, g))} className={css.continuer}>
            {t("continuer")}
          </button>
        ) : null}
      </div>
      <div role="img" aria-label={t("tour")} className={css.tour}>
        {g.questions.map((x, k) => (
          <div key={x.texte} data-pose={k < p.justes ? (k % 2 ? "pair" : "impair") : undefined} className={css.etage} style={{ width: `${100 - k * 9}%` }}>
            <span className={css.fenetre} />
            <span className={css.fenetre} />
          </div>
        ))}
      </div>
    </div>
  );
}

function PlateauTri({ g, partie: p, changer }: Props<Tri>) {
  return (
    <div className={css.tri}>
      <div className={css.produit}>{g.produits[p.rang]?.nom}</div>
      <div className={css.etals} style={{ gridTemplateColumns: `repeat(${g.etals.length}, minmax(0, 1fr))` }}>
        {g.etals.map((nom, k) => (
          <button key={nom} type="button" onClick={() => changer(ranger(p, g, k))} className={css.etal}>
            <span className={css.nomEtal}>{nom}</span>
            <span className={css.panier}>
              {g.produits
                .slice(0, p.rang)
                .filter((x) => x.etal === k)
                .map((x) => (
                  <span key={x.nom} className={css.range}>
                    {x.nom}
                  </span>
                ))}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function PlateauPaires({ g, partie: p, changer }: Props<Paires>) {
  const t = useTranslations("jeux.Monde");
  return (
    <div className={css.paires}>
      {g.cartes.map((nom, n) => {
        const etat = p.gagnees.includes(n) ? "gagnee" : p.ouvertes.includes(n) ? "ouverte" : undefined;
        return (
          <button key={nom} type="button" onClick={() => changer(retourner(p, g, n))} aria-label={etat ? nom : t("carteCachee", { rang: n + 1 })} data-etat={etat} className={css.cartePaire}>
            {etat ? nom : "?"}
          </button>
        );
      })}
    </div>
  );
}

function PlateauPhrase({ g, partie: p, changer }: Props<Phrases>) {
  const t = useTranslations("jeux.Monde");
  const mots = g.phrases[p.rang]?.mots ?? [];
  return (
    <div className={css.phrase}>
      <div className={css.pont}>
        {p.poses.map((n) => (
          <button key={n} type="button" onClick={() => changer(retirer(p, n))} className={css.motPose}>
            {mots[n]}
          </button>
        ))}
      </div>
      <div className={css.reserve}>
        {mots.map((mot, n) =>
          p.poses.includes(n) ? null : (
            <button key={mot} type="button" onClick={() => changer(poser(p, n))} className={css.motLibre}>
              {mot}
            </button>
          ),
        )}
      </div>
      <button type="button" onClick={() => changer(traverser(p, g))} className={css.traverser}>
        {t("traverser")}
      </button>
    </div>
  );
}

function PlateauMots({ g, partie: p, changer, SousTitre }: Props<Mots> & { SousTitre: "h2" | "h3" }) {
  const t = useTranslations("jeux.Monde");
  const cases = casesTrouvees(g, p.trouves);
  return (
    <div className={css.mots}>
      <div className={css.grille}>
        {[...g.grille].map((lettre, n) => (
          <button key={n} type="button" onClick={() => changer(toucherLettre(p, g, n))} data-etat={p.depuis === n ? "depart" : cases.get(n)} className={css.lettre}>
            {lettre}
          </button>
        ))}
      </div>
      <div className={css.liste}>
        <SousTitre className={css.listeTitre}>{t("motsForet")}</SousTitre>
        <div className={css.listeMots}>
          {Object.keys(g.theme).map((mot) => (
            <span key={mot} data-trouve={p.trouves.includes(mot) || undefined} className={css.mot}>
              {mot}
            </span>
          ))}
        </div>
        <Texte taille={16}>{t("motsBonus")}</Texte>
      </div>
    </div>
  );
}

export function Plateau({ partie, changer, SousTitre }: { partie: Partie; changer: (p: Partie) => void; SousTitre: "h2" | "h3" }) {
  const g = jeu(partie.id);
  const commun = { partie, changer };
  switch (g.genre) {
    case "quiz":
      return <PlateauQuiz g={g} {...commun} />;
    case "tri":
      return <PlateauTri g={g} {...commun} />;
    case "paires":
      return <PlateauPaires g={g} {...commun} />;
    case "phrase":
      return <PlateauPhrase g={g} {...commun} />;
    case "mots":
      return <PlateauMots g={g} {...commun} SousTitre={SousTitre} />;
  }
}
