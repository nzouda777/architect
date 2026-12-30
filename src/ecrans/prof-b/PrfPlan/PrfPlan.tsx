"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import form from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { ChoixClasse, CoqueProf, type ClasseCourte, type Prof } from "@/ecrans/prof-a/commun";
import impression from "@/ecrans/prof-a/commun.module.css";
import { Papier } from "@/ecrans/prof-a/Impression";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { garderCase, supprimerCase } from "@/server/actions/prof-b";
import { Aller, Bouton, BoutonLien, Carte, Champ, cx, EntetePage, Icone, Liste, Note, Pile, Rang, Texte, Titre } from "@/ui";
import { GENRES_PLAN, type GenrePlan } from "../contrats";
import { SemainePapier } from "../SemainePapier";
import css from "./PrfPlan.module.css";

export type CaseVue = { id: string; titre: string; detail: string; genre: GenrePlan; /** Un défi donné dans l'application : sa case mène à ses résultats. */ defi?: string };
export type JourVue = { iso: string; nom: string; cases: CaseVue[] };
export type PlanVue = {
  classe: ClasseCourte | null;
  classes: ClasseCourte[];
  /** « 4 janvier » */
  date: string;
  jours: JourVue[];
  /** Vraie route : les semaines voisines, et le droit de modifier. */
  voisines?: { avant: string; apres: string };
};
type Choix = { jour: string; case: CaseVue | null };

export function PrfPlan({ prof, vue: v }: { prof: Prof; vue: PlanVue }) {
  const router = useRouter();
  const t = useTranslations("prof-b.PrfPlan");
  const [ouvert, setOuvert] = useState<Choix | null>(null);
  const [papier, setPapier] = useState<object | null>(null);
  const [fait, setFait] = useState<"enregistre" | "supprime" | null>(null);
  const vers = (semaine: string) => `${route("PrfPlan")}?classe=${v.classe?.id ?? ""}&semaine=${semaine}`;
  const voisine = (texte: string, semaine: string | undefined) =>
    semaine ? (
      <BoutonLien variante="s" href={vers(semaine)}>
        {texte}
      </BoutonLien>
    ) : (
      <Bouton variante="s">{texte}</Bouton>
    );
  return (
    <CoqueProf prof={prof} actif="PrfPlan" className={impression.imprimable}>
      <EntetePage titre={t("titre", { date: v.date })} sousTitre={v.classe?.nom}>
        <Rang>
          {voisine(t("precedente"), v.voisines?.avant)}
          {voisine(t("suivante"), v.voisines?.apres)}
          <Bouton variante="s" onClick={() => setPapier({})}>
            <Icone nom="imprimante" />
            {t("imprimer")}
          </Bouton>
        </Rang>
      </EntetePage>
      {v.classe ? <ChoixClasse classes={v.classes} actuelle={v.classe.id} vers={(id) => `${route("PrfPlan")}?classe=${id}`} /> : null}
      {v.classe ? null : (
        <Note>
          {t("sansClasse")} <Aller href={route("PrfNouvelle")}>{t("creerClasse")}</Aller>
        </Note>
      )}
      <div className={css.defile} role="region" aria-label={t("semaine")} tabIndex={0}>
        <div className={css.semaine}>
          {v.jours.map((j) => (
            <div key={j.iso} className={css.jour}>
              <strong className={css.nom}>{j.nom}</strong>
              {j.cases.map((c) => {
                const contenu = (
                  <>
                    <strong>{c.titre}</strong>
                    <br />
                    {c.detail}
                  </>
                );
                const classe = cx(css.case, css[c.genre]);
                if (!v.voisines)
                  return (
                    <div key={c.id} className={classe}>
                      {contenu}
                    </div>
                  );
                const nom = { titre: c.titre, detail: c.detail, jour: j.nom };
                return c.defi ? (
                  <Aller key={c.id} href={route("PrfResultats", { id: c.defi })} aria-label={t("voirDefi", nom)} className={classe}>
                    {contenu}
                  </Aller>
                ) : (
                  <button key={c.id} type="button" className={classe} aria-label={t("modifierCase", nom)} onClick={() => (setFait(null), setOuvert({ jour: j.iso, case: c }))}>
                    {contenu}
                  </button>
                );
              })}
              {v.voisines && v.classe ? (
                <button type="button" className={css.ajouter} aria-label={t("ajouterLe", { jour: j.nom })} onClick={() => (setFait(null), setOuvert({ jour: j.iso, case: null }))}>
                  {t("ajouter")}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </div>
      {fait ? (
        <Note ton="reussite" annonce>
          {t(fait)}
        </Note>
      ) : null}
      {ouvert && v.classe ? (
        <Formulaire
          key={`${ouvert.jour}:${ouvert.case?.id ?? ""}`}
          choix={ouvert}
          classe={v.classe.id}
          jours={v.jours}
          fermer={(x) => {
            setOuvert(null);
            setFait(x);
            if (x) router.refresh();
          }}
        />
      ) : null}
      <Carte fond="info">
        <Rang repartir="entre">
          <Pile ecart={4} className={css.programme}>
            <Titre niveau={2}>{t("remplir")}</Titre>
            <Texte taille={16}>{t("remplirTexte")}</Texte>
          </Pile>
          <BoutonLien variante="y" href={route("CoursIA")}>
            {t("proposer")}
          </BoutonLien>
        </Rang>
      </Carte>
      {papier ? (
        <Papier de={papier}>
          <SemainePapier titre={v.classe ? t("agenda", { classe: v.classe.nom, date: v.date }) : t("titre", { date: v.date })} jours={v.jours} />
        </Papier>
      ) : null}
    </CoqueProf>
  );
}

function Formulaire({ choix, classe, jours, fermer }: { choix: Choix; classe: string; jours: readonly JourVue[]; fermer: (fait: "enregistre" | "supprime" | null) => void }) {
  const t = useTranslations("prof-b.PrfPlan");
  const c = useTranslations("prof-b.commun");
  const message = useMessage();
  const garder = useEnvoi(garderCase);
  const enlever = useEnvoi(supprimerCase);
  const [titre, setTitre] = useState(choix.case?.titre ?? "");
  const [genre, setGenre] = useState<GenrePlan>(choix.case?.genre ?? "lecon");
  const [jour, setJour] = useState(choix.jour);
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Entre accolades : un navigateur récent rend une promesse, que React prendrait pour un nettoyage.
    void boite.current?.querySelector("input:not([type=hidden])")?.scrollIntoView({ block: "center" });
  }, []);
  const etat = garder.donnees?.etat ?? enlever.donnees?.etat;
  const suite = useRef(fermer);
  useEffect(() => {
    suite.current = fermer;
  });
  useEffect(() => {
    if (etat === "enregistre" || etat === "supprime") suite.current(etat);
  }, [etat]);
  const faux = garder.reponse?.etat === "invalide" && garder.reponse.champs.titre ? t("titreFaux") : undefined;
  return (
    <div ref={boite}>
      <Carte>
        <Titre niveau={2}>{choix.case ? t("modifier") : t("nouveau")}</Titre>
        <form method="post" noValidate onSubmit={soumettre(garder.envoyer)} className={form.form}>
          <input type="hidden" name="classe" value={classe} />
          {choix.case ? <input type="hidden" name="case" value={choix.case.id} /> : null}
          <div className={css.champs}>
            <Champ autoFocus className={css.large} etiquette={t("quoi")} name="titre" maxLength={120} autoComplete="off" value={titre} onChange={(e) => setTitre(e.target.value)} erreur={faux} />
            <Liste className={css.court} etiquette={t("genre")} name="genre" value={genre} onChange={(e) => setGenre(e.target.value as GenrePlan)}>
              {GENRES_PLAN.map((g) => (
                <option key={g} value={g}>
                  {t(g)}
                </option>
              ))}
            </Liste>
            <Liste className={css.court} etiquette={t("jour")} name="jour" value={jour} onChange={(e) => setJour(e.target.value)}>
              {jours.map((j) => (
                <option key={j.iso} value={j.iso}>
                  {j.nom}
                </option>
              ))}
            </Liste>
          </div>
          <Rang>
            <Bouton type="submit" enCours={garder.enCours}>
              {t("enregistrer")}
            </Bouton>
            {genre === "defi" ? (
              <BoutonLien variante="s" href={`${route("PrfDefi")}?classe=${classe}`}>
                {t("preparer")}
              </BoutonLien>
            ) : null}
            <Bouton variante="s" onClick={() => fermer(null)}>
              {c("annuler")}
            </Bouton>
          </Rang>
        </form>
        {choix.case ? (
          <form method="post" noValidate onSubmit={soumettre(enlever.envoyer)} className={form.form}>
            <input type="hidden" name="classe" value={classe} />
            <input type="hidden" name="case" value={choix.case.id} />
            <Rang>
              <Bouton type="submit" variante="r" enCours={enlever.enCours}>
                {t("supprimer")}
              </Bouton>
            </Rang>
          </form>
        ) : null}
        <Souci>{etat === "plein" ? t("plein") : faux ? null : (message(garder.reponse) ?? message(enlever.reponse))}</Souci>
      </Carte>
    </div>
  );
}
