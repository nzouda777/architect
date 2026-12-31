"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { FormAction } from "@/ecrans/cpt/FormAction";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { apresDeuxPoints } from "@/i18n/deux-points";
import { route } from "@/routes";
import { creerCode, donnerAdapte } from "@/server/actions/prof-a";
import { Aller, BoutonLien, Formulaire, Icone, Note, Texte } from "@/ui";
import { cheminEquipes, CLE_RECHERCHE } from "../contrats";
import { ChoixClasse, CoqueProf, useNotion, type ClasseCourte, type Notion, type Prof } from "../commun";
import css from "./Classe.module.css";

type Etat = { cle: "terminee" | "termine" | "programmee" | "programme" | "enCours" | "brouillon" } | { quand: string };
export type LigneSequence =
  | { id: string; genre: "lecon"; numero: number; titre: string; lues: number; visible: string | null; etat: Etat }
  | { id: string; genre: "defi"; titre: string; faits: number; total: number; etat: Etat; ouvre: string | null; vers?: string }
  | { id: string; genre: "evaluation"; titre: string; detail: string; etat: Etat; vers?: string };
export type Suite = { cle: "niveauSuivant" | "rappelEnvoye" | "continuer" | "aRevoir" | "partageRefuse" } | { groupe: string };
export type LigneEleve = {
  id: string;
  nom: string;
  /** `null` : pas encore fait. `undefined` : pas donné à cet élève. */
  defi: { points: number; total: number } | null | undefined;
  quiz: { points: number; total: number; faible: boolean } | null | undefined;
  suite: Suite;
};
export type ClasseVue = {
  id: string;
  nom: string;
  eleves: number;
  code: string | null;
  blocage: { eleves: number; notion: Notion; jeuPret: boolean } | null;
  sequences: { titre: string | null; lignes: LigneSequence[] }[];
  tableau: LigneEleve[];
  /** Maquette : seuls les premiers prénoms sont des liens. Vraie route : tous. */
  liens?: number;
};

const Points = ({ de }: { de: LigneEleve["defi"] }) => {
  const t = useTranslations("prof-a.Classe");
  return de === undefined ? t("sansObjet") : de === null ? t("aFaire") : t("resultat", de);
};

const Titre = ({ vers, children }: { vers?: string; children: string }) =>
  vers ? (
    <Aller href={vers} className={css.titreLien}>
      {children}
    </Aller>
  ) : (
    children
  );

export function Classe({ prof, classes = [], classe: c }: { prof: Prof; classes?: readonly ClasseCourte[]; classe: ClasseVue }) {
  const t = useTranslations("prof-a.Classe");
  const notion = useNotion();
  const router = useRouter();
  const menu = useId();
  const [ouvert, setOuvert] = useState(false);
  const chercher = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Jamais dans l'adresse : ce texte peut contenir un prénom.
    const q = new FormData(e.currentTarget).get("q");
    try {
      sessionStorage.setItem(CLE_RECHERCHE, typeof q === "string" ? q.trim().slice(0, 100) : "");
    } catch {
      // Navigation privée stricte : la page de recherche s'ouvre vide.
    }
    router.push(route("PrfRecherche"));
  };
  const etat = (e: Etat) => ("quand" in e ? e.quand : t(e.cle));
  const suite = (s: Suite) => ("groupe" in s ? t("groupe", { notion: s.groupe }) : t(s.cle));
  return (
    <CoqueProf prof={prof} actif="Classe" className={css.coque} classeContenu={css.contenu}>
      <div className={css.outils}>
        <Formulaire role="search" onSubmit={chercher} className={css.formulaire}>
          <label className={css.recherche}>
            <Icone nom="loupe" couleur="#2340C8" className={css.loupe} />
            <input type="search" name="q" maxLength={100} autoComplete="off" aria-label={t("rechercher")} placeholder={t("chercher")} className={css.saisie} />
          </label>
        </Formulaire>
        <BoutonLien variante="y" href={`${route("PrfDefi")}?classe=${c.id}`}>
          {t("donnerUnDefi")}
        </BoutonLien>
        <BoutonLien variante="s" href={route("PrfEleves", { id: c.id })}>
          {t("ajouterDesEleves")}
        </BoutonLien>
        <BoutonLien variante="s" href={route("PrfNouvelle")}>
          {t("nouvelleClasse")}
        </BoutonLien>
      </div>
      <ChoixClasse classes={classes} actuelle={c.id} vers={(id) => route("Classe", { id })} />
      <div className={css.entete}>
        <div>
          <h1 className={css.nom}>{c.nom}</h1>
          <p className={css.detail}>{t("vousVoyez", { n: c.eleves })}</p>
        </div>
        <div className={css.code}>
          {c.code ? (
            <>
              {t.rich("code", { code: c.code, fort: (x) => <strong>{x}</strong> })}
              <br />
              <Aller href={route("PrfCartes", { id: c.id })}>{t("imprimerLesCartes")}</Aller>
            </>
          ) : (
            <>
              {t("sansCode")}
              <FormAction action={creerCode} champs={{ classe: c.id }} variante="s">
                {t("creerUnCode")}
              </FormAction>
            </>
          )}
        </div>
      </div>
      {c.blocage ? <Blocage classe={c.id} blocage={c.blocage} titre={t("bloquent", { n: c.blocage.eleves, notion: notion(c.blocage.notion) })} /> : null}
      <div className={css.colonnes}>
        <div className={css.sequence}>
          {c.sequences.map((s) => (
            <section key={s.titre ?? ""} className={css.groupe}>
              <h2 className={css.titre}>{s.titre ? t("sequence", { titre: apresDeuxPoints(s.titre) }) : t("horsSequence")}</h2>
              {s.lignes.map((l) => (
                <div key={l.id} className={css.ligne}>
                  <div className={css.gauche}>
                    <strong className={css.fort}>
                      {l.genre === "lecon" ? (
                        t("leconN", { n: l.numero, titre: apresDeuxPoints(l.titre) })
                      ) : (
                        <Titre vers={l.vers}>{l.genre === "defi" ? t("defiTitre", { titre: apresDeuxPoints(l.titre) }) : l.titre}</Titre>
                      )}
                    </strong>
                    <span className={css.gris}>
                      {l.genre === "lecon"
                        ? l.visible
                          ? t("visible", { quand: l.visible })
                          : t("luePar", { n: l.lues })
                        : l.genre === "evaluation"
                          ? l.detail
                          : l.ouvre
                            ? t("ouvre", { quand: l.ouvre })
                            : t("terminePar", { faits: l.faits, total: l.total })}
                    </span>
                  </div>
                  <span className={css.gras}>{etat(l.etat)}</span>
                </div>
              ))}
            </section>
          ))}
          {c.sequences.length === 0 ? <Texte>{t("aucuneActivite")}</Texte> : null}
          <button type="button" className={css.ajouter} aria-expanded={ouvert} aria-controls={menu} onClick={() => setOuvert(!ouvert)}>
            {t("ajouter")}
          </button>
          {ouvert ? (
            <ul id={menu} className={css.menu}>
              <li>
                <Aller href={route("CoursIAAjout")}>{t("ajouterLecon")}</Aller>
              </li>
              <li>
                <Aller href={`${route("PrfDefi")}?classe=${c.id}`}>{t("ajouterDefi")}</Aller>
              </li>
              <li>
                <Aller href={route("Studio")}>{t("ajouterQuiz")}</Aller>
              </li>
              <li>
                <Aller href={route("CoursIAAjout")}>{t("ajouterFichier")}</Aller>
              </li>
              <li>
                <Aller href={cheminEquipes(c.id)}>{t("ajouterEquipes")}</Aller>
              </li>
            </ul>
          ) : null}
        </div>
        <section className={css.eleves}>
          <h2 className={css.titre}>{t("ouEnSont")}</h2>
          <div className={css.defile} role="region" aria-label={t("ouEnSont")} tabIndex={0}>
            <table className={css.tableau}>
              <thead>
                <tr>
                  <th scope="col" className={css.colEleve}>
                    {t("eleve")}
                  </th>
                  <th scope="col" className={css.colDefi}>
                    {t("defi")}
                  </th>
                  <th scope="col" className={css.colQuiz}>
                    {t("quiz")}
                  </th>
                  <th scope="col" className={css.colSuite}>
                    {t("suite")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {c.tableau.map((e, i) => (
                  <tr key={e.id}>
                    <th scope="row" className={css.gras}>
                      {c.liens === undefined || i < c.liens ? <Aller href={route("PrfFiche", { id: e.id })}>{e.nom}</Aller> : e.nom}
                    </th>
                    <td>
                      <Points de={e.defi} />
                    </td>
                    <td className={e.quiz?.faible ? css.faible : undefined}>
                      <Points de={e.quiz} />
                    </td>
                    <td>{suite(e.suite)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </CoqueProf>
  );
}

/** Un geste : le jeu de révision part aux élèves qui bloquent. */
function Blocage({ classe, blocage: b, titre }: { classe: string; blocage: NonNullable<ClasseVue["blocage"]>; titre: string }) {
  const t = useTranslations("prof-a.Classe");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(donnerAdapte);
  const donne = donnees?.etat === "donne" || donnees?.etat === "deja" ? donnees : null;
  if (donne)
    return (
      <Note ton="reussite" annonce>
        {t.rich("envoye", { n: donne.eleves, lien: (x) => <Aller href={route("PrfResultats", { id: donne.defi })}>{x}</Aller> })}
      </Note>
    );
  const pret = b.jeuPret && donnees?.etat !== "sans_jeu";
  return (
    <>
      <div className={css.alerte}>
        <Texte taille={17}>
          <strong>{titre}</strong> {pret ? t("jeuPret", { n: b.eleves }) : t("sansJeu")}
        </Texte>
        {pret ? (
          <Formulaire noValidate onSubmit={soumettre(envoyer)}>
            <input type="hidden" name="classe" value={classe} />
            <input type="hidden" name="notion" value={b.notion.slug} />
            <button type="submit" className={css.envoyer} disabled={enCours} aria-busy={enCours || undefined}>
              {t("envoyerAuGroupe")}
            </button>
          </Formulaire>
        ) : (
          <Aller href={route("CoursIAAjout")} className={css.envoyer}>
            {t("creerUnJeu")}
          </Aller>
        )}
      </div>
      <Souci>{message(reponse)}</Souci>
    </>
  );
}
