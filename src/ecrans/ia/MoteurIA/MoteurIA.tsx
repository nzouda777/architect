"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { route } from "@/routes";
import { Aller, cx, Texte, useNavigation } from "@/ui";
import { AvisIA } from "../AvisIA";
import { BORNES_IA, type CarteCours, type ClasseVue, type CoursVue, type EtatIA, type TypeJeu, type TypeVue } from "../contrats";
import { DESSINS } from "../dessins";
import { useLancer, useSuivi, type GestesIA } from "../gestes";
import { cleProposition } from "../useLignes";
import { Depot, DepotAvecLecon, type Depart } from "./Depot";
import { Etapes } from "./Etapes";
import { Proposition } from "./Proposition";
import css from "./MoteurIA.module.css";

const [BLANC, NUIT, BLEU, GRIS, ENCRE_GRISE] = ["#FFFFFF", "#141B3D", "#2340C8", "#DDE1F3", "#4A5275"];

export interface MoteurVue {
  cartes: CarteCours[];
  /** `null` : le formulaire de dépôt. */
  cours: CoursVue | null;
  /** Type ouvert au départ. */
  type?: TypeJeu;
  ia: EtatIA;
  classe: ClasseVue | null;
}
type Props = { admin: boolean; vue: MoteurVue; /** Absent : maquette. */ gestes?: GestesIA; depart?: Depart };

/** Onglets de l'administration. Chacun a sa page ; un rôle ne voit que les siennes. */
export function Onglets({ actif, visibles = ["cours", "modeles", "reglages"] }: { actif: "cours" | "modeles" | "reglages"; visibles?: readonly ("cours" | "modeles" | "reglages")[] }) {
  const t = useTranslations("ia.MoteurIA.onglets");
  const pages = { cours: route("AdminIA"), modeles: route("AdminIATypes"), reglages: route("AdminIAReglages") };
  return (
    <nav aria-label={t("nom")} className={css.onglets}>
      {visibles.map((x) => (
        <Aller key={x} href={pages[x]} aria-current={x === actif ? "page" : undefined} className={cx(css.onglet, css.ongletLien)} style={x === actif ? { background: NUIT, color: BLANC } : { background: "transparent", color: NUIT }}>
          {t(x)}
        </Aller>
      ))}
    </nav>
  );
}
export const CadreMoteur = ({ children }: { children: ReactNode }) => <div className={css.moteur}>{children}</div>;

export function MoteurIA({ admin, vue, gestes, depart }: Props) {
  const t = useTranslations("ia.MoteurIA");
  const tia = useTranslations("ia");
  const base = route(admin ? "AdminIA" : "CoursIA");
  const vers = (cours: string, type?: string) => `${base}?cours=${cours}${type ? `&jeu=${type}` : ""}`;
  const neuf = vue.cours === null;
  const etat = (c: CarteCours) => (admin && c.envoye ? t("carte.envoye") : !admin && c.donne ? t("carte.donne", { classe: c.donne }) : c.valides ? t("carte.valides", { n: c.valides }) : t("carte.aRelire"));
  return (
    <>
      {gestes ? <AvisIA ia={vue.ia} equipe={admin} /> : null}
      <div className={css.cartes}>
        <Aller href={route(admin ? "AdminIAAjout" : "CoursIAAjout")} aria-current={neuf ? "page" : undefined} className={cx(css.ajouter, css.carteLien)} style={{ border: `3px dashed ${neuf ? NUIT : "#8A94C4"}`, background: neuf ? NUIT : BLANC, color: neuf ? BLANC : BLEU }}>
          <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true" className={css.plus}>
            <path d="M13 4V22M4 13H22" />
          </svg>
          {t("ajouter")}
        </Aller>
        {vue.cartes.map((c) => {
          const actif = vue.cours?.id === c.id;
          return (
            <Aller key={c.id} href={vers(c.id)} aria-current={actif ? "page" : undefined} className={cx(css.carte, css.carteLien)} style={{ border: `3px solid ${actif ? BLEU : "transparent"}` }}>
              <strong className={css.carteTitre}>{c.titre}</strong>
              <span className={css.gris}>{[tia(`matieres.${c.matiere as "sciences"}`), admin ? c.par : c.annee ? tia("annee", { n: c.annee }) : null].filter(Boolean).join(", ")}</span>
              <strong className={css.carteEtat} style={{ color: c.valides || (admin ? c.envoye : c.donne) ? "#1B6B3C" : "#94290C" }}>
                {etat(c)}
              </strong>
            </Aller>
          );
        })}
      </div>
      {vue.cours ? <Ouvert key={vue.cours.id} admin={admin} cours={vue.cours} vue={vue} gestes={gestes} /> : <>{gestes && !admin ? <DepotAvecLecon ia={vue.ia} gestes={gestes} vers={vers} /> : <Depot ia={vue.ia} gestes={gestes} depart={depart} vers={vers} />}</>}
    </>
  );
}

const ERREURS = ["manque", "budget", "ferme", "nom", "cours"] as const;
export function useErreurTache() {
  const t = useTranslations("ia.erreurs");
  return (code: string | null) => t(ERREURS.find((x) => x === code) ?? "panne");
}

function Ouvert({ admin, cours: c, vue, gestes }: { admin: boolean; cours: CoursVue; vue: MoteurVue; gestes?: GestesIA }) {
  const t = useTranslations("ia.MoteurIA");
  const tia = useTranslations("ia");
  const router = useRouter();
  const { pousser } = useNavigation();
  const erreur = useErreurTache();
  const [type, setType] = useState<TypeJeu>(() => vue.type ?? c.types.find((x) => x.fit === 2 && x.lignes.length)?.type ?? c.types.find((x) => x.lignes.length)?.type ?? c.types.find((x) => x.fit > 0)?.type ?? "mots");
  const [lu, setLu] = useState(false);
  const [efface, setEfface] = useState(false);
  const { souci, setSouci, occupe, demander, lancer } = useLancer();
  const attend = c.etat === "analyse" || c.types.some((x) => x.etat === "en_cours");
  useSuivi(c.id, attend && c.modifiable, gestes?.suivre);
  const v = c.types.find((x) => x.type === type) ?? c.types[0];
  const valides = c.types.filter((x) => x.etat === "valide");
  const possibles = c.types.filter((x) => x.fit > 0).length;
  const fait = admin ? c.envoye : c.donne !== null;
  const matiere = tia(`matieres.${c.matiere as "sciences"}`);

  const preparer = (x: TypeVue) =>
    gestes &&
    lancer(async () => {
      const r = await demander(gestes.preparer, { cours: c.id, type: x.type });
      if (!r) return;
      if (r.etat === "limite") setSouci(tia("erreurs.limite", { date: r.repart }));
      else if (r.etat === "ferme") setSouci(tia(`etat.${r.raison}`));
      else if (r.etat === "manque" || r.etat === "retire") setSouci(tia(`erreurs.${r.etat}`));
      if (r.etat === "lance" || r.etat === "deja") router.refresh();
    });
  const refaire = () =>
    gestes &&
    lancer(async () => {
      const r = await demander(gestes.reanalyser, { cours: c.id });
      if (r?.etat === "ferme") setSouci(tia(`etat.${r.raison}`));
      else if (r) router.refresh();
    });
  const supprimer = () => gestes && lancer(async () => void ((await demander(gestes.effacer, { cours: c.id })) && pousser(route(admin ? "AdminIA" : "CoursIA"))));
  const envoyer = () => gestes?.envoyer && lancer(async () => void ((await demander(gestes.envoyer!, { cours: c.id })) && router.refresh()));

  const pret = valides.length > 0 && !fait;
  const aDonner = valides.find((x) => x.type === type) ?? valides[0];
  const styleBarre = fait ? { background: "#D3F1E2", color: "#0F5A3C" } : valides.length ? { background: NUIT, color: BLANC } : { background: "#EDF0FF", color: NUIT };
  const styleEnvoi = pret ? { background: "#FFC21A", color: NUIT } : { background: GRIS, color: ENCRE_GRISE };
  const classe = c.donne ?? vue.classe?.nom ?? "";
  const libelle = fait ? t("bar.fait") : admin ? t("bar.envoyer") : vue.classe ? t("bar.donner", { classe }) : t("bar.creerClasse");
  return (
    <section className={css.ouvert}>
      <div className={css.entete}>
        <div className={css.enteteTexte}>
          <h2 className={css.coursTitre}>{c.titre}</h2>
          <p className={css.coursDetail}>
            {t("cours.detail", { matiere, annee: c.annee ? tia("annee", { n: c.annee }) : "", par: c.par ? t("cours.par", { nom: c.par }) : "", n: c.phrases.length })}
            {gestes && !c.modifiable ? ` ${t("cours.lectureSeule")}` : ""}
          </p>
        </div>
        <button type="button" onClick={() => setLu(!lu)} aria-expanded={lu} className={css.bouton}>
          {t(lu ? "cours.masquer" : "cours.voir")}
        </button>
      </div>
      {lu ? (
        <div className={css.phrases}>
          {c.phrases.map((p, i) => (
            <Texte key={i}>
              <strong className={css.numero}>{i + 1}</strong> {p}
              {c.ecartees.includes(i + 1) ? <em className={css.ecartee}> {t("cours.ecartee")}</em> : null}
            </Texte>
          ))}
        </div>
      ) : null}
      {c.ecartees.length ? <p className={css.doute}>{t("cours.ecartees", { n: c.ecartees.length })}</p> : null}
      {c.horsSujet ? <p className={css.doute}>{t("cours.horsSujet")}</p> : null}
      {c.etat === "analyse" ? (
        <div className={css.pile} role="status">
          <h3 className={css.sousTitre}>{t("form.lit")}</h3>
          <Etapes faites={1} />
          <Texte gris>{t("cours.attente")}</Texte>
        </div>
      ) : c.etat === "echec" ? (
        <div className={css.manque}>
          <strong className={css.manqueTitre}>{t("cours.echec")}</strong>
          <p className={css.manqueTexte}>{erreur(c.erreur)}</p>
          {c.modifiable && c.erreur !== "nom" ? (
            <button type="button" onClick={refaire} disabled={occupe || !vue.ia.ouverte} className={css.bouton}>
              {t("cours.refaire")}
            </button>
          ) : (
            <Aller href={route(admin ? "AdminIAAjout" : "CoursIAAjout")} className={cx(css.bouton, css.lienBouton)}>
              {t("jeu.completer")}
            </Aller>
          )}
        </div>
      ) : (
        <div className={css.deuxColonnes}>
          <div className={css.types}>
            <h3 className={css.typesTitre}>{t("cours.possibles", { n: possibles, total: c.types.length })}</h3>
            {c.types.map((x) => {
              const d = DESSINS[x.type];
              const actif = x.type === v?.type;
              return (
                <button key={x.type} type="button" onClick={() => setType(x.type)} aria-pressed={actif} className={css.type} style={{ background: actif ? NUIT : "transparent", color: actif ? BLANC : NUIT }}>
                  <span className={css.signe} style={{ background: x.fit ? d.couleur : GRIS, color: d.fonce || !x.fit ? NUIT : BLANC }}>
                    {d.signe}
                  </span>
                  <span className={css.souple}>
                    <strong className={css.typeNom}>{t(`types.${x.type}.nom`)}</strong>
                    {t(`cours.fit.${x.fit}`)}
                  </span>
                  {x.etat === "valide" ? (
                    <svg width="24" height="24" viewBox="0 0 24 24" role="img" aria-label={t("cours.valide")} className={css.fixe}>
                      <circle cx="12" cy="12" r="12" fill="#1B6B3C" />
                      <path d="M6 12L11 17L18 8" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : null}
                </button>
              );
            })}
          </div>
          {v ? (
            <div className={css.proposition}>
              <div>
                <h3 className={css.jeuTitre}>{t(`types.${v.type}.nom`)}</h3>
                <p className={css.jeuTexte}>{v.fit ? v.raison || t(`types.${v.type}.pourquoi`) : t("jeu.nonConvient")}</p>
              </div>
              {v.lignes.length ? (
                <Proposition key={cleProposition(c, v)} v={v} cours={c} gestes={gestes} modifiable={c.modifiable} minimum={gestes ? BORNES_IA[v.type].min : 3} />
              ) : v.etat === "en_cours" ? (
                <div className={css.manque} role="status">
                  <strong className={css.manqueTitre}>{t("jeu.enCours")}</strong>
                  <p className={css.manqueTexte}>{t("jeu.enCoursTexte")}</p>
                </div>
              ) : v.fit === 0 ? (
                <div className={css.manque}>
                  <strong className={css.manqueTitre}>{t("jeu.rien")}</strong>
                  <p className={css.manqueTexte}>{v.raison || (v.etat === "echec" ? erreur(v.erreur) : t(`manque.${v.type === "frise" || v.type === "carte" || v.type === "enquete" ? v.type : "autre"}`))}</p>
                  <Aller href={route(admin ? "AdminIAAjout" : "CoursIAAjout")} className={cx(css.bouton, css.lienBouton)}>
                    {t("jeu.completer")}
                  </Aller>
                </div>
              ) : (
                <div className={css.manque}>
                  <strong className={css.manqueTitre}>{t(v.etat === "echec" ? "jeu.echec" : c.modifiable ? "jeu.preparer" : "jeu.pasEncore")}</strong>
                  <p className={css.manqueTexte}>
                    {v.etat === "echec" ? erreur(v.erreur) : c.modifiable ? t("jeu.preparerTexte") : null} {admin ? null : t("jeu.compte")}
                  </p>
                  {c.modifiable ? (
                    <button type="button" onClick={() => preparer(v)} disabled={occupe || !vue.ia.ouverte} className={css.valider} style={occupe || !vue.ia.ouverte ? { background: GRIS, color: ENCRE_GRISE } : { background: BLEU, color: BLANC }}>
                      {t(v.etat === "echec" ? "jeu.reessayer" : "jeu.preparer")}
                    </button>
                  ) : null}
                </div>
              )}
              <Souci>{souci}</Souci>
            </div>
          ) : null}
        </div>
      )}
      <div className={css.barre} style={styleBarre}>
        <strong aria-live="polite" className={css.barreTexte}>
          {fait ? (admin ? t("bar.envoye") : t("bar.donne", { classe })) : valides.length ? t("bar.valides", { n: valides.length }) : t("bar.aucun")}
        </strong>
        {!admin && pret && gestes ? (
          <Aller href={vue.classe ? `${route("PrfDefi")}?jeu=${aDonner?.jeu}&classe=${vue.classe.id}` : route("PrfNouvelle")} className={cx(css.valider, css.lienPrincipal)} style={styleEnvoi}>
            {libelle}
          </Aller>
        ) : (
          <button type="button" onClick={envoyer} disabled={!pret || occupe || !c.modifiable} className={css.valider} style={styleEnvoi}>
            {libelle}
          </button>
        )}
      </div>
      {gestes && c.modifiable ? (
        <div className={css.piedCours}>
          {efface ? (
            <>
              <span>{t("cours.effacerQuestion")}</span>
              <button type="button" onClick={supprimer} disabled={occupe} className={css.bouton}>
                {t("cours.oui")}
              </button>
              <button type="button" onClick={() => setEfface(false)} className={css.bouton}>
                {t("cours.non")}
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setEfface(true)} className={css.modifier}>
              {t("cours.effacer")}
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}
