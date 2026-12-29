import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { JOUEUR_DEMO, MISSION_DEMO } from "@/ecrans/jeux/Monde/demonstration";
import { Monde } from "@/ecrans/jeux/Monde/Monde";
import { route } from "@/routes";
import { Aller, Apercu, cx, EntetePublic, Grille, PiedPublic } from "@/ui";
import { Comparaison, Gestes, Heures, Offres, Questions } from "./interactif";
import { DecorFinal, DecorHeros, MaisonBriques, VisageBrique } from "./dessins";
import css from "./Accueil.module.css";

const PROMESSES = ["cours", "validation", "loi", "appareils"] as const;
const A_AIDER = [
  ["felix", 38],
  ["jacob", 31],
  ["naomi", 46],
] as const;

type SectionProps = { fond?: string; className?: string; children: ReactNode };
const Section = ({ fond, className, children }: SectionProps) => (
  <section className={cx(css.section, fond)}>
    <div className={cx(css.largeur, className)}>{children}</div>
  </section>
);

function Heros() {
  const t = useTranslations("site.Accueil");
  return (
    <section className={css.heros}>
      <DecorHeros />
      <div className={cx(css.largeur, css.herosLigne)}>
        <div className={css.herosTexte}>
          <h1 className={css.herosTitre}>{t("heros.titre")}</h1>
          <p className={css.chapeau}>{t("heros.texte")}</p>
          <div className={css.essai}>
            {/* Le courriel ne passe jamais dans l'adresse : l'inscription le redemande. */}
            <input type="email" autoComplete="email" aria-label={t("heros.courriel")} placeholder={t("heros.courriel")} className={css.essaiCourriel} />
            <Aller href={route("Inscription")} className={cx(css.appel, css.essaiBouton)}>
              {t("heros.bouton")}
            </Aller>
          </div>
          <p className={css.gratuit}>{t("heros.gratuit")}</p>
        </div>
        <div className={css.herosApercu}>
          <div className={css.cadre}>
            <Apercu format="heros">
              <Monde joueur={JOUEUR_DEMO} mission={MISSION_DEMO} depart="tri" integre />
            </Apercu>
          </div>
          <div className={cx(css.flotte, css.carteRelire)}>
            <strong className={css.carteTitre}>{t("cartes.pret")}</strong>
            {t("cartes.elements")}
            <div className={css.carteActions}>
              <span className={css.valider}>{t("cartes.valider")}</span>
              <span className={css.modifier}>{t("cartes.modifier")}</span>
            </div>
          </div>
          <div className={cx(css.flotte, css.carteAider)}>
            <strong className={css.carteTitreSeul}>{t("cartes.aider")}</strong>
            <div className={css.notes}>
              {A_AIDER.map(([nom, note]) => [
                <span key={nom}>{t(`cartes.${nom}`)}</span>,
                <span key={`${nom}-note`} className={css.note}>
                  <span className={css.noteBarre} style={{ width: `${note}%` }} />
                </span>,
              ])}
            </div>
          </div>
        </div>
      </div>
      <div className={css.promesses}>
        <div className={cx(css.largeur, css.promessesGrille)}>
          {PROMESSES.map((p) => (
            <span key={p}>
              <strong className={css.promesse}>{t(`promesses.${p}.titre`)}</strong>
              {t(`promesses.${p}.texte`)}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function Gains() {
  const t = useTranslations("site.Accueil.gains");
  return (
    <Section className={css.pile}>
      <h2 className={css.gainsTitre}>{t("titre")}</h2>
      <Grille min={380} ecart={20}>
        <div className={css.gainMaison}>
          <h3 className={css.gainGrandTitre}>{t("maison.titre")}</h3>
          <p>{t("maison.texte")}</p>
          <MaisonBriques etiquette={t("dessin")} />
        </div>
        <div className={css.gainErreur}>
          <h3 className={css.gainTitre}>{t("erreur.titre")}</h3>
          <p>{t("erreur.texte")}</p>
          <div className={css.bulleLigne}>
            <span className={css.bulleBriko}>
              <VisageBrique />
            </span>
            <span className={css.bulle}>{t("bulle")}</span>
          </div>
        </div>
        <div className={css.gainSuivi}>
          <h3 className={css.gainTitre}>{t("suivi.titre")}</h3>
          <p>{t("suivi.texte")}</p>
          <Aller href={route("SitEnseignants")} className={css.gainLienClair}>
            {t("suivi.lien")}
          </Aller>
        </div>
        <div className={css.gainFiches}>
          <h3 className={css.gainTitre}>{t("fiches.titre")}</h3>
          <p>{t("fiches.texte")}</p>
          <Aller href={route("SitEnseignants")} className={css.gainLienClair}>
            {t("fiches.lien")}
          </Aller>
        </div>
        <div className={css.gainParents}>
          <h3 className={css.gainTitre}>{t("parents.titre")}</h3>
          <p>{t("parents.texte")}</p>
          <Aller href={route("SitFamilles")} className={css.gainLien}>
            {t("parents.lien")}
          </Aller>
        </div>
      </Grille>
    </Section>
  );
}

function Preuves() {
  const t = useTranslations("site.Accueil.preuves");
  return (
    <Section className={css.preuves}>
      <div className={css.etude}>
        <div className={css.etudeTexte}>
          <h2>{t("titre")}</h2>
          <p className={css.etudePhrase}>{t("texte")}</p>
          <p className={css.etudeSource}>{t.rich("source", { lien: (mots) => <Aller href={route("Legal", { document: "methode" })}>{mots}</Aller> })}</p>
        </div>
        <div role="img" aria-label={t("dessin")} className={css.cent}>
          {Array.from({ length: 100 }, (_, i) => (
            <span key={i} className={cx(css.point, i < 50 ? css.moitie : i < 69 && css.progres)} />
          ))}
        </div>
      </div>
      <div className={css.raisons}>
        {(["0", "1", "2"] as const).map((i) => (
          <div key={i}>
            <h3>{t(`raisons.${i}.titre`)}</h3>
            <p className={css.raisonTexte}>{t(`raisons.${i}.texte`)}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Comparatif() {
  const t = useTranslations("site.Accueil.comparatif");
  const colonnes: string[] = t.raw("colonnes");
  const rangees: { critere: string; cellules: string[] }[] = t.raw("rangees");
  return (
    <Section fond={css.creme} className={css.comparatifPile}>
      <h2>{t("titre")}</h2>
      <div className={css.comparatif} role="region" aria-label={t("titre")} tabIndex={0}>
        <table className={css.tableau}>
          <thead>
            <tr>
              <th scope="col" className={css.colonneCritere}>
                {t("critere")}
              </th>
              {colonnes.map((nom, i) => (
                <th key={nom} scope="col" className={i ? css.colonne : css.colonneArchitect}>
                  {nom}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rangees.map((r) => (
              <tr key={r.critere}>
                <th scope="row" className={css.critere}>
                  {r.critere}
                </th>
                {r.cellules.map((c, i) => (
                  <td key={i} className={i ? css.cellule : css.celluleArchitect}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/** Page d'accueil. `partie={2}` commence à la section des heures récupérées, comme la seconde photo de la maquette. */
export function Accueil({ partie = 1 }: { partie?: 1 | 2 }) {
  const t = useTranslations("site.Accueil");
  return (
    <div className={css.accueil}>
      {partie === 1 ? <EntetePublic /> : null}
      <main>
        {partie === 1 ? (
          <>
            <Heros />
            <Section className={css.comparer}>
              <Comparaison />
            </Section>
            <Section fond={css.creme} className={css.pile}>
              <Gestes />
            </Section>
            <Section fond={css.nuit} className={css.jouer}>
              <h2>{t("jouer.titre")}</h2>
              <p className={css.jouerTexte}>{t("jouer.texte")}</p>
              <div className={css.jouerCadre}>
                <Apercu format="grand">
                  <Monde joueur={JOUEUR_DEMO} mission={MISSION_DEMO} integre />
                </Apercu>
              </div>
              <Aller href={route("Inscription")} className={css.appel}>
                {t("jouer.bouton")}
              </Aller>
            </Section>
            <Gains />
          </>
        ) : null}
        <Section fond={css.heures} className={css.heuresLigne}>
          <Heures />
        </Section>
        <Preuves />
        <Comparatif />
        <Section className={css.offres}>
          <Offres />
        </Section>
        <Section fond={css.questions} className={css.questionsLigne}>
          <div className={css.questionsTitre}>
            <h2>{t("questions.titre")}</h2>
            <p className={css.questionsContact}>
              <Aller href={route("Contact")} className={css.contactLien}>
                {t("questions.contact")}
              </Aller>
            </p>
          </div>
          <Questions />
        </Section>
        <section className={css.final}>
          <DecorFinal />
          <div className={cx(css.largeur, css.finalTexte)}>
            <h2 className={css.finalTitre}>{t("final.titre")}</h2>
            <p className={css.chapeau}>{t("final.texte")}</p>
            <Aller href={route("Inscription")} className={css.appel}>
              {t("final.bouton")}
            </Aller>
          </div>
        </section>
      </main>
      <PiedPublic />
    </div>
  );
}
