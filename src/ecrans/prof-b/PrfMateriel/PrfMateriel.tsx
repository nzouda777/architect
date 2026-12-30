"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { ChoixClasse, CoqueProf, type ClasseCourte, type Prof } from "@/ecrans/prof-a/commun";
import impression from "@/ecrans/prof-a/commun.module.css";
import { FORMES } from "@/ecrans/prof-a/contrats";
import { Papier } from "@/ecrans/prof-a/Impression";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { lireFiche } from "@/server/actions/prof-b";
import { Bouton, BoutonLien, Carte, cx, EntetePage, Lien, Liste, Note, Rang, RondIcone, Texte, type NomIcone } from "@/ui";
import commun from "../commun.module.css";
import type { FicheVue } from "../contrats";
import { CartesRectoVerso } from "../Fiche";
import type { JourVue } from "../PrfPlan/PrfPlan";
import { SemainePapier } from "../SemainePapier";
import css from "./PrfMateriel.module.css";

const MATERIEL = [
  ["cartons", "drapeau"],
  ["acces", "personne"],
  ["diplomes", "trophee"],
  ["tableau", "etoile"],
  ["cartes", "livre"],
  ["agenda", "calendrier"],
] as const satisfies readonly (readonly [string, NomIcone])[];
type Quoi = (typeof MATERIEL)[number][0];

export type MaterielVue = {
  classe: ClasseCourte | null;
  classes: ClasseCourte[];
  /** Prénom et initiale, en ordre alphabétique. */
  eleves: string[];
  /** Jeux qui font de bonnes cartes recto verso. */
  jeux: { id: string; titre: string }[];
  plan: { date: string; jours: JourVue[] };
};

export function PrfMateriel({ prof, vue: v }: { prof: Prof; vue: MaterielVue }) {
  const t = useTranslations("prof-b.PrfMateriel");
  const c = useTranslations("prof-b.commun");
  const message = useMessage();
  const [quoi, setQuoi] = useState<Quoi | null>(null);
  const [papier, setPapier] = useState<{ fiche?: FicheVue } | null>(null);
  const [jeu, setJeu] = useState(v.jeux[0]?.id ?? "");
  const [reponse, setReponse] = useState<Reponse<FicheVue | null> | null>(null);
  const [enCours, lancer] = useTransition();
  const prevu = v.plan.jours.some((j) => j.cases.length);

  /** Ce qui empêche d'imprimer, avec l'endroit où aller. */
  const manque = (x: Quoi) => (x === "tableau" && !v.classe ? "classe" : x === "agenda" && !v.classe ? "classe" : x === "agenda" && !prevu ? "plan" : x === "cartes" && !v.jeux.length ? "jeu" : null);
  const exporter = (x: Quoi) => {
    setQuoi(x);
    setReponse(null);
    setPapier(x === "cartes" || manque(x) ? null : {});
  };
  const cartes = () =>
    lancer(async () => {
      const r = await lireFiche({ jeu });
      setReponse(r);
      if (r.etat === "ok" && r.donnees) setPapier({ fiche: r.donnees });
    });
  const souci = quoi ? manque(quoi) : null;

  return (
    <CoqueProf prof={prof} actif="PrfBiblio" className={impression.imprimable}>
      <EntetePage retour={<Lien href={route("PrfBiblio")}>{c("retourBiblio")}</Lien>} titre={t("titre")} sousTitre={t("sousTitre")} />
      {v.classe ? <ChoixClasse classes={v.classes} actuelle={v.classe.id} vers={(id) => `${route("PrfMateriel")}?classe=${id}`} /> : null}
      <div className={commun.g250}>
        {MATERIEL.map(([x, icone]) => (
          <Carte key={x}>
            <RondIcone icone={icone} taille={64} />
            <h3 className={commun.titre21}>{t(x)}</h3>
            <Texte taille={16}>{t(`${x}Texte`)}</Texte>
            {x === "acces" ? (
              <BoutonLien variante="s" href={v.classe ? route("PrfCartes", { id: v.classe.id }) : route("PrfNouvelle")} aria-label={t("exporterQuoi", { quoi: t(x) })}>
                {c("exporter")}
              </BoutonLien>
            ) : (
              <Bouton variante="s" onClick={() => exporter(x)} aria-label={t("exporterQuoi", { quoi: t(x) })}>
                {c("exporter")}
              </Bouton>
            )}
            {quoi !== x ? null : souci ? (
              <Note ton="attente" annonce>
                {t(souci === "classe" ? "sansClasse" : souci === "plan" ? "sansPlan" : "aucunJeu")}{" "}
                <Lien href={route(souci === "classe" ? "PrfNouvelle" : souci === "plan" ? "PrfPlan" : "Studio")}>{t(souci === "classe" ? "creerClasse" : souci === "plan" ? "voirPlan" : "creer")}</Lien>
              </Note>
            ) : x === "cartes" ? (
              <>
                <Liste autoFocus etiquette={t("choixJeu")} value={jeu} onChange={(e) => setJeu(e.target.value)}>
                  {v.jeux.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.titre}
                    </option>
                  ))}
                </Liste>
                <Rang>
                  <Bouton enCours={enCours} onClick={cartes}>
                    {t("imprimerCartes")}
                  </Bouton>
                </Rang>
                <Souci>{message(reponse)}</Souci>
              </>
            ) : (
              <Note ton="reussite" annonce>
                {x === "cartons" ? (
                  <>
                    {t("apresCartons")} <Lien href={route("PrfBiblio")}>{t("choisirJeu")}</Lien>
                  </>
                ) : (
                  t("ouvert")
                )}
              </Note>
            )}
          </Carte>
        ))}
      </div>
      {papier && quoi ? (
        <Papier de={papier}>
          <Feuilles quoi={quoi} vue={v} fiche={papier.fiche} />
        </Papier>
      ) : null}
    </CoqueProf>
  );
}

function Feuilles({ quoi, vue: v, fiche }: { quoi: Quoi; vue: MaterielVue; fiche?: FicheVue }) {
  const t = useTranslations("prof-b.PrfMateriel");
  switch (quoi) {
    case "cartons":
      return (
        <div className={css.cartons}>
          {FORMES.map((d, i) => (
            <div key={d} className={cx(css.carton, css[`forme${i}`])}>
              <svg viewBox="0 0 40 40" aria-hidden="true">
                <path d={d} fill="#141B3D" />
              </svg>
              {t("forme", { n: String(i) })}
            </div>
          ))}
        </div>
      );
    case "diplomes":
      return [0, 1].map((i) => (
        <section key={i} className={css.diplome}>
          <h2>{t("diplome")}</h2>
          <div>
            {t("bravo")}
            <br />
            <span className={css.ligne} />
          </div>
          <div>
            {t("pour")}
            <br />
            <span className={css.ligne} />
          </div>
          <div className={css.bas}>
            <span>{t("leDate")} : ______________</span>
            <span>{t("signature")} : ______________</span>
          </div>
        </section>
      ));
    case "tableau":
      return (
        <section>
          <h2 className={css.titre}>
            {t("reussite")}, {v.classe?.nom}
          </h2>
          <p>{t("reussiteTexte")}</p>
          <table className={css.reussites}>
            <thead>
              <tr>
                <th scope="col">{t("eleve")}</th>
                {Array.from({ length: 10 }, (_, i) => (
                  <td key={i} />
                ))}
              </tr>
            </thead>
            <tbody>
              {v.eleves.map((e) => (
                <tr key={e}>
                  <th scope="row">{e}</th>
                  {Array.from({ length: 10 }, (_, i) => (
                    <td key={i} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      );
    case "cartes":
      return fiche ? <CartesRectoVerso fiche={fiche} gros={false} /> : null;
    case "agenda":
      return <SemainePapier titre={`${v.classe?.nom ?? ""}, ${t("agendaTitre", { date: v.plan.date }).toLowerCase()}`} jours={v.plan.jours} vide={t("agendaVide")} />;
    case "acces":
      return null;
  }
}
