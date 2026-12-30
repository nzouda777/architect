"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { creerGroupe, donnerAdapte } from "@/server/actions/prof-a";
import { Aller, cx, Formulaire, Note, Rang, Texte } from "@/ui";
import { ChoixClasse, CoqueProf, useNotion, type ClasseCourte, type Notion, type Prof } from "../commun";
import css from "./Suivi.module.css";

export type EleveSuivi = {
  id: string;
  nom: string;
  prenom: string;
  /** Une valeur par notion, `null` sans résultat. */
  notes: readonly (number | null)[];
  semaines: readonly number[];
  blocage: string | null;
  activite: { quand: string; minutes: number } | null;
  jeux: readonly { titre: string; points: number; total: number }[];
  aTravailler: Notion | null;
  /** Faux : le parent refuse le partage des progrès. */
  partage: boolean;
};
export type SuiviVue = {
  classe: ClasseCourte;
  classes: readonly ClasseCourte[];
  du: string;
  au: string;
  /** Maquette : huit élèves sur vingt-huit. Vraie route : toute la classe. */
  extrait?: number;
  notions: readonly Notion[];
  freine: { notion: Notion; eleves: number } | null;
  eleves: readonly EleveSuivi[];
};

const moyenne = (e: EleveSuivi) => {
  const notes = e.notes.filter((n) => n !== null);
  return notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : 101;
};

export function Suivi({ prof, suivi: s }: { prof: Prof; suivi: SuiviVue }) {
  const t = useTranslations("prof-a.Suivi");
  const c = useTranslations("prof-a.commun");
  const locale = useLocale();
  const [ordre, setOrdre] = useState<"aide" | "nom">("aide");
  const liste = s.eleves.toSorted((a, b) => (ordre === "aide" ? moyenne(a) - moyenne(b) : 0) || a.nom.localeCompare(b.nom, locale));
  const [choisi, setChoisi] = useState(liste[0]?.id);
  const eleve = s.eleves.find((e) => e.id === choisi) ?? liste[0];
  const resultats = s.eleves.some((e) => e.notes.some((n) => n !== null));
  return (
    <CoqueProf prof={prof} actif="Suivi" className={css.coque} classeContenu={css.contenu}>
      <ChoixClasse classes={s.classes} actuelle={s.classe.id} vers={(id) => `${route("Suivi")}?classe=${id}`} />
      <Rang aligner="bas" repartir="entre">
        <div>
          <h1 className={css.titre}>{s.freine ? t("freine", { slug: s.freine.notion.slug, nom: s.freine.notion.nom, classe: s.classe.nom }) : t(resultats ? "toutVaBien" : "pasEncore", { classe: s.classe.nom })}</h1>
          <p className={css.periode}>{t("activite", { du: s.du, au: s.au, montres: s.extrait ? s.eleves.length : 0, total: s.extrait ?? 0 })}</p>
        </div>
        <div role="group" aria-label={t("ordre")} className={css.ordre}>
          <button type="button" onClick={() => setOrdre("aide")} aria-pressed={ordre === "aide"} className={css.tri}>
            {t("aAider")}
          </button>
          <button type="button" onClick={() => setOrdre("nom")} aria-pressed={ordre === "nom"} className={css.tri}>
            {t("parNom")}
          </button>
        </div>
      </Rang>
      {eleve ? (
        <div className={css.colonnes}>
          <section className={css.large}>
            <div className={css.defile} role="region" aria-label={t("tableau")} tabIndex={0}>
              <table className={css.tableau}>
                <thead>
                  <tr>
                    <th scope="col" className={css.colEleve}>
                      {t("eleve")}
                    </th>
                    {s.notions.map((n) => (
                      <th key={n.slug} scope="col" className={css.colNotion}>
                        {n.nom}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {liste.map((e) => (
                    <tr key={e.id}>
                      <th scope="row" className={css.cellule}>
                        <button type="button" onClick={() => setChoisi(e.id)} aria-pressed={e.id === eleve.id} className={css.eleve}>
                          {e.nom}
                        </button>
                      </th>
                      {e.notes.map((n, i) => (
                        <td key={s.notions[i]?.slug ?? i} className={cx(css.note, n !== null && (n < 50 ? css.bas : n < 75 ? css.moyen : css.haut))}>
                          {n === null ? "" : c("pourcent", { n })}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={css.legende}>
              {(["bas", "moyen", "haut"] as const).map((x) => (
                <span key={x} className={css.repere}>
                  <span className={cx(css.carre, css[x])} />
                  {t(x === "bas" ? "moins50" : x === "moyen" ? "de50a74" : "plus75")}
                </span>
              ))}
            </div>
            {s.freine ? <Groupe classe={s.classe.id} freine={s.freine} /> : resultats ? null : <Note>{t("aucunResultat")}</Note>}
          </section>
          <Panneau key={eleve.id} classe={s.classe.id} eleve={eleve} />
        </div>
      ) : (
        <Note ton="attente">
          {c("rien")} <Aller href={route("PrfEleves", { id: s.classe.id })}>{c("ajouterDesEleves")}</Aller>
        </Note>
      )}
    </CoqueProf>
  );
}

function Groupe({ classe, freine }: { classe: string; freine: NonNullable<SuiviVue["freine"]> }) {
  const t = useTranslations("prof-a.Suivi");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(creerGroupe);
  return (
    <>
      <div className={css.alerte}>
        <p className={css.phrase}>
          <strong>{t("sous50", { n: freine.eleves, notion: freine.notion.nom.toLowerCase() })}</strong> {t("formez")}
        </p>
        {donnees ? (
          <span role="status" className={css.cree}>
            {t("groupeCree", { n: donnees.eleves })}
          </span>
        ) : null}
        {donnees ? (
          <Aller href={`${route("PrfDefi")}?classe=${classe}&groupe=${donnees.groupe}&notion=${freine.notion.slug}`} className={css.creer}>
            {t("leurDonner")}
          </Aller>
        ) : (
          <Formulaire noValidate onSubmit={soumettre(envoyer)}>
            <input type="hidden" name="classe" value={classe} />
            <input type="hidden" name="notion" value={freine.notion.slug} />
            <button type="submit" className={css.creer} disabled={enCours} aria-busy={enCours || undefined}>
              {t("creerLeGroupe")}
            </button>
          </Formulaire>
        )}
      </div>
      <Souci>{message(reponse)}</Souci>
    </>
  );
}

function Panneau({ classe, eleve: e }: { classe: string; eleve: EleveSuivi }) {
  const t = useTranslations("prof-a.Suivi");
  const classeT = useTranslations("prof-a.Classe");
  const notion = useNotion();
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(donnerAdapte);
  const quand = e.activite ? e.activite.quand : "jamais";
  return (
    <aside className={css.panneau}>
      <div>
        <h2 className={css.nom}>{e.nom}</h2>
        <p className={css.detail}>{t("derniereActivite", { quand, minutes: e.activite?.minutes ?? 0 })}</p>
      </div>
      {e.partage ? (
        <>
          {e.semaines.length ? (
            <div>
              <strong>{t("scoreMoyen")}</strong>
              <div role="img" aria-label={t("scoreLecture", { n: e.semaines.length, debut: e.semaines[0]!, fin: e.semaines.at(-1)! })} className={css.barres}>
                {e.semaines.map((v, i) => (
                  <div key={i} className={css.barre}>
                    {v}
                    <div className={css.plein} style={{ height: `${v}px` }} />
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div>
            <strong>{t("ceQuiBloque")}</strong>
            <p className={css.detail}>{e.blocage ?? t("rienDeNote")}</p>
          </div>
          <div>
            <strong>{t("derniersJeux")}</strong>
            {e.jeux.length ? (
              e.jeux.map((g, i) => (
                <div key={i} className={css.jeu}>
                  <span>{g.titre}</span>
                  <strong>{classeT("resultat", { points: g.points, total: g.total })}</strong>
                </div>
              ))
            ) : (
              <p className={css.detail}>{t("aucunJeu")}</p>
            )}
          </div>
        </>
      ) : (
        <Texte>{t("sansPartage")}</Texte>
      )}
      <div className={css.actions}>
        {e.partage && e.aTravailler ? (
          <Formulaire noValidate onSubmit={soumettre(envoyer)} className={commun.form}>
            <input type="hidden" name="classe" value={classe} />
            <input type="hidden" name="eleve" value={e.id} />
            <input type="hidden" name="notion" value={e.aTravailler.slug} />
            <button type="submit" className={css.donner} disabled={enCours} aria-busy={enCours || undefined}>
              {t("donner")}
            </button>
          </Formulaire>
        ) : (
          <Aller href={`${route("PrfDefi")}?classe=${classe}&eleve=${e.id}`} className={css.donner}>
            {t("donner")}
          </Aller>
        )}
        <Aller href={`${route("PrfMessages")}?eleve=${e.id}`} className={css.ecrire}>
          {t("ecrire")}
        </Aller>
        <Aller href={route("PrfFiche", { id: e.id })} className={css.fiche}>
          {t("fiche")}
        </Aller>
      </div>
      <p aria-live="polite" className={css.message}>
        {donnees?.etat === "donne"
          ? t("donne", { prenom: e.prenom, titre: donnees.titre })
          : donnees?.etat === "deja"
            ? t("deja", { prenom: e.prenom, titre: donnees.titre })
            : donnees?.etat === "sans_jeu" && e.aTravailler
              ? t("sansJeu", { notion: notion(e.aTravailler) })
              : message(reponse)}
      </p>
    </aside>
  );
}
