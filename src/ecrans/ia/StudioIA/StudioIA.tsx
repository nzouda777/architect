"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import { route } from "@/routes";
import { Aller, Rang, Texte, useNavigation } from "@/ui";
import { AvisIA } from "../AvisIA";
import { COURS_MAX, type ClasseVue, type CoursVue, type EtatIA, type NomTrouve, type TypeJeu } from "../contrats";
import { DESSINS_STUDIO } from "../dessins";
import { ChampFichier, NomsTrouves, useFichier } from "../Fichiers";
import { useLancer, useSuivi, type GestesIA } from "../gestes";
import { useErreurTache } from "../MoteurIA/MoteurIA";
import { cleProposition } from "../useLignes";
import { Relecture } from "./Relecture";
import css from "./StudioIA.module.css";

const ETAPES = ["lecon", "notions", "jeux", "relecture"] as const;
type Etape = 1 | 2 | 3 | 4;
export interface StudioIAVue {
  cours: CoursVue | null;
  /** Texte de départ, avant tout dépôt. */
  texte: string;
  type: TypeJeu | null;
  ia: EtatIA;
  classes: ClasseVue[];
  lecons: { id: string; titre: string; texte: string }[];
}

export const styleSuite = (bloque: boolean) => (bloque ? { background: "#DDE1F3", color: "#4A5275" } : { background: "#2340C8", color: "#FFFFFF" });

/** Un cours devient un jeu, en quatre étapes. L'étape est dans l'adresse (`#lecon`, `#jeux`, `#relecture`) : « Précédent » et le rechargement marchent. */
export function StudioIA({ prof, vue, gestes, depart = 1 }: { prof: Prof; vue: StudioIAVue; gestes?: GestesIA; depart?: Etape }) {
  const t = useTranslations("ia.StudioIA");
  const tia = useTranslations("ia");
  const router = useRouter();
  const { pousser } = useNavigation();
  const erreur = useErreurTache();
  const { cours } = vue;
  const [voulue, setVoulue] = useState<Etape>(depart);
  const [texte, setTexte] = useState(vue.texte);
  const [classe, setClasse] = useState(vue.classes[0]?.id ?? "");
  const [minutes, setMinutes] = useState<10 | 20>(10);
  const [choisi, setChoisi] = useState<TypeJeu | null>(vue.type);
  const [notions, setNotions] = useState<Record<string, boolean>>({});
  const [noms, setNoms] = useState<NomTrouve[]>([]);
  const [lecons, setLecons] = useState(false);
  const fichier = useFichier(gestes?.fichier, setTexte);
  const { souci, setSouci, occupe, demander, lancer } = useLancer();

  const type = choisi ?? cours?.types.find((x) => x.fit === 2)?.type ?? cours?.types.find((x) => x.fit > 0)?.type ?? null;
  const v = cours?.types.find((x) => x.type === type) ?? null;
  // Une adresse ne peut pas sauter une étape : sans cours, on dépose ; sans proposition, on choisit.
  const etape: Etape = !cours ? 1 : voulue === 4 && !v?.lignes.length ? 3 : voulue;
  const analyse = cours?.etat === "analyse";
  const prepare = v?.etat === "en_cours";
  useSuivi(cours?.id ?? null, analyse || (cours?.types.some((x) => x.etat === "en_cours") ?? false), gestes?.suivre);

  useEffect(() => {
    if (!gestes) return;
    const lire = () => {
      const i = ETAPES.findIndex((x) => `#${x}` === window.location.hash);
      setVoulue(i < 0 ? 1 : ((i + 1) as Etape));
    };
    // « Précédent » rend la page gardée par le navigateur, parfois d'avant la préparation du jeu : on la relit.
    const revenir = () => {
      lire();
      router.refresh();
    };
    lire();
    window.addEventListener("hashchange", lire);
    window.addEventListener("popstate", revenir);
    return () => {
      window.removeEventListener("hashchange", lire);
      window.removeEventListener("popstate", revenir);
    };
  }, [gestes, router]);
  const adresse = (n: Etape, c = cours?.id, jeu = type) => `${route("StudioIA")}${c ? `?cours=${c}${jeu ? `&jeu=${jeu}` : ""}` : ""}#${ETAPES[n - 1]}`;
  const aller = (n: Etape) => {
    setVoulue(n);
    setSouci(null);
    if (gestes) window.history.pushState(null, "", adresse(n));
  };
  const ferme = (raison: "cle" | "arret" | "budget") => setSouci(tia(`etat.${raison}`));

  const notionGardee = (id: string, garde: boolean) => notions[id] ?? garde;
  const gardees = cours?.notions.filter((n) => notionGardee(n.id, n.garde)) ?? [];
  const bloque =
    occupe ||
    (etape === 1 && (!texte.trim() || fichier.occupe || (gestes !== undefined && !vue.ia.ouverte && texte === vue.texte && !cours) || (gestes !== undefined && !vue.ia.ouverte && texte !== vue.texte))) ||
    (etape === 2 && (analyse || cours?.etat === "echec" || (cours !== null && cours.notions.length > 0 && gardees.length === 0))) ||
    (etape === 3 && (!v || v.fit === 0 || prepare || (gestes !== undefined && !vue.ia.ouverte && !v.lignes.length)));

  const suite = () => {
    if (!gestes) return aller(Math.min(4, etape + 1) as Etape);
    if (etape === 1) {
      if (cours && texte === vue.texte) return aller(2);
      return lancer(async () => {
        setNoms([]);
        const r = await demander(gestes.deposer, { texte, annee: vue.classes.find((c) => c.id === classe)?.annee ?? null });
        if (r?.etat === "noms") setNoms(r.noms);
        else if (r?.etat === "court") setSouci(tia("erreurs.court"));
        else if (r?.etat === "ferme") ferme(r.raison);
        else if (r?.etat === "depose") {
          setNotions({});
          setChoisi(null);
          setVoulue(2);
          pousser(adresse(2, r.cours, null));
        }
      });
    }
    if (etape === 2)
      return lancer(async () => {
        const changees = cours!.notions.some((n) => notionGardee(n.id, n.garde) !== n.garde);
        if (changees) {
          const r = await demander(gestes.notions!, { cours: cours!.id, notions: gardees.map((n) => n.id) });
          if (!r) return;
          if (r.etat === "vide") return setSouci(tia("erreurs.vide"));
          router.refresh();
        }
        aller(3);
      });
    if (v!.lignes.length) return aller(4);
    lancer(async () => {
      const r = await demander(gestes.preparer, { cours: cours!.id, type: v!.type, minutes });
      if (!r) return;
      if (r.etat === "limite") setSouci(tia("erreurs.limite", { date: r.repart }));
      else if (r.etat === "ferme") ferme(r.raison);
      else if (r.etat === "manque" || r.etat === "retire") setSouci(tia(`erreurs.${r.etat}`));
      else {
        // L'étape 4 s'ouvre d'elle-même quand les lignes arrivent.
        setVoulue(4);
        pousser(adresse(4, cours!.id, v!.type));
      }
    });
  };
  const refaire = () =>
    gestes &&
    cours &&
    lancer(async () => {
      const r = await demander(gestes.reanalyser, { cours: cours.id });
      if (r?.etat === "ferme") ferme(r.raison);
      else if (r) router.refresh();
    });
  const nomType = (x: TypeJeu) => (x === "quiz" ? t("quiz") : tia(`MoteurIA.types.${x}.nom`));

  return (
    <CoqueProf prof={prof} actif="CoursIA" className={css.page} classeContenu={css.contenu}>
      <Rang repartir="entre">
        <h1 className={css.titre}>{t("titre")}</h1>
        <Aller href={route("CoursIA")} className={css.lienCours}>
          {t("mesCours")}
        </Aller>
        <Aller href={route("Studio")} className={css.lienStudio}>
          {t("sansIA")}
        </Aller>
      </Rang>
      {gestes ? <AvisIA ia={vue.ia} /> : null}
      <ol className={css.etapes}>
        {([0, 1, 2, 3] as const).map((i) => (
          <li key={i} aria-current={i + 1 === etape ? "step" : undefined} className={css.etape} style={{ background: i + 1 === etape ? "#141B3D" : i + 1 < etape ? "#CBD4FF" : "#EDF0FF", color: i + 1 === etape ? "#FFFFFF" : "#141B3D" }}>
            {t(`etapes.${i}`)}
          </li>
        ))}
      </ol>
      {etape === 1 ? (
        <div className={css.colonnes}>
          <div className={css.gauche}>
            <label htmlFor="cours" className={css.etiquette}>
              {t("cours")}
            </label>
            <textarea id="cours" value={texte} maxLength={COURS_MAX} onChange={(e) => setTexte(e.target.value)} className={css.texte} />
            <div className={css.boutons}>
              <button type="button" onClick={fichier.choisir} disabled={fichier.occupe} className={css.bouton}>
                {t("importer")}
              </button>
              <button type="button" onClick={() => fichier.dire("photo")} className={css.bouton}>
                {t("photo")}
              </button>
              <button type="button" onClick={() => setLecons(!lecons)} aria-expanded={lecons} className={css.bouton}>
                {t("lecon")}
              </button>
            </div>
            {lecons ? (
              vue.lecons.length ? (
                <label className={css.champ}>
                  {t("choisirLecon")}
                  <select value="" onChange={(e) => setTexte(vue.lecons.find((l) => l.id === e.target.value)?.texte ?? texte)} className={css.choix}>
                    <option value="" />
                    {vue.lecons.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.titre}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <Texte>{t("aucuneLecon")}</Texte>
              )
            ) : null}
            {gestes ? <ChampFichier f={fichier} etiquette={t("importer")} /> : null}
            {cours && texte !== vue.texte ? <Texte>{t("changer")}</Texte> : null}
            <NomsTrouves noms={noms} />
          </div>
          <div className={css.droite}>
            <label className={css.champ}>
              {t("classe")}
              <select value={classe} onChange={(e) => setClasse(e.target.value)} className={css.choix}>
                {vue.classes.length ? null : <option value="">{t("sansClasse")}</option>}
                {vue.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
            </label>
            <label className={css.champ}>
              {t("duree")}
              <select value={minutes} onChange={(e) => setMinutes(e.target.value === "20" ? 20 : 10)} className={css.choix}>
                {([10, 20] as const).map((n) => (
                  <option key={n} value={n}>
                    {t("dureeN", { n })}
                  </option>
                ))}
              </select>
            </label>
            <Difficulte reel={gestes !== undefined} />
            <p className={css.confiance}>{t("confiance")}</p>
          </div>
        </div>
      ) : null}
      {etape === 2 && cours ? (
        <div className={css.pile}>
          <h2 className={css.sousTitre}>{t("notionsTitre")}</h2>
          {analyse ? (
            <p role="status" className={css.confiance}>
              {t("analyse")} {tia("MoteurIA.cours.attente")}
            </p>
          ) : cours.etat === "echec" ? (
            <div className={css.confiance}>
              <p className={css.sansMarge}>
                <strong>{tia("MoteurIA.cours.echec")}</strong> {erreur(cours.erreur)}
              </p>
              {cours.erreur === "nom" ? null : (
                <button type="button" onClick={refaire} disabled={occupe || !vue.ia.ouverte} className={css.bouton}>
                  {tia("MoteurIA.cours.refaire")}
                </button>
              )}
            </div>
          ) : (
            <>
              <Texte>{t(cours.notions.length ? "notionsTexte" : "aucuneNotion")}</Texte>
              {cours.horsSujet ? <p className={css.confiance}>{tia("MoteurIA.cours.horsSujet")}</p> : null}
              {cours.ecartees.length ? <p className={css.confiance}>{tia("MoteurIA.cours.ecartees", { n: cours.ecartees.length })}</p> : null}
              {cours.notions.map((n) => {
                const on = notionGardee(n.id, n.garde);
                return (
                  <label key={n.id} className={css.notion}>
                    <input type="checkbox" checked={on} onChange={() => setNotions({ ...notions, [n.id]: !on })} className={css.case} />
                    <span>
                      <strong className={css.notionTitre}>{n.titre}</strong>
                      {t("dansLeCours", { source: n.source })}
                    </span>
                  </label>
                );
              })}
            </>
          )}
        </div>
      ) : null}
      {etape === 3 && cours ? (
        <div className={css.pile}>
          <h2 className={css.sousTitre}>{t("jeuTitre")}</h2>
          <Texte>{t("jeuTexte")}</Texte>
          <div className={css.modeles}>
            {(gestes ? [...cours.types].sort((a, b) => b.fit - a.fit) : cours.types).map((m) => (
              <button key={m.type} type="button" onClick={() => setChoisi(m.type)} aria-pressed={m.type === type} className={css.modele} style={{ border: `3px solid ${m.type === type ? "#2340C8" : "#DDE1F3"}` }}>
                <span className={css.modeleHaut} style={{ background: DESSINS_STUDIO[m.type].couleur }}>
                  {DESSINS_STUDIO[m.type].tuiles.map((x, i) => (
                    <span key={i} className={css.signe}>
                      {x}
                    </span>
                  ))}
                </span>
                <span className={css.modeleTexte}>
                  <strong className={css.modeleTitre}>{nomType(m.type)}</strong>
                  <span className={css.adaptation}>{t(`fit.${m.fit}`)}</span>
                  {m.raison || (m.fit ? tia(`MoteurIA.types.${m.type}.pourquoi`) : tia(`MoteurIA.manque.${m.type === "frise" || m.type === "carte" || m.type === "enquete" ? m.type : "autre"}`))}
                </span>
              </button>
            ))}
          </div>
          {gestes ? (
          <div aria-live="polite">
            {prepare ? (
              <p className={css.confiance}>
                {t("prepare")} {tia("MoteurIA.jeu.enCoursTexte")}
              </p>
            ) : v?.etat === "echec" ? (
              <p className={css.confiance}>
                <strong>{tia("MoteurIA.jeu.echec")}.</strong> {erreur(v.erreur)}
              </p>
            ) : null}
          </div>
          ) : null}
        </div>
      ) : null}
      {etape === 4 && cours && v ? (
        <Relecture
          key={cleProposition(cours, v)}
          v={v}
          titre={cours.titre}
          gestes={gestes}
          modifiable={cours.modifiable}
          classe={vue.classes.find((c) => c.id === classe) ?? null}
          precedent={() => aller(3)}
          publier={(jeu) => pousser(classe ? `${route("PrfDefi")}?jeu=${jeu}&classe=${classe}` : route("PrfNouvelle"))}
        />
      ) : (
        <>
          <Souci>{souci}</Souci>
          <div className={css.pied}>
            <button type="button" onClick={() => aller(Math.max(1, etape - 1) as Etape)} disabled={etape === 1} className={css.precedente} style={{ color: etape === 1 ? "#6B7294" : "#141B3D" }}>
              {t("precedente")}
            </button>
            <button type="button" onClick={suite} disabled={bloque} className={css.suivante} style={styleSuite(bloque)}>
              {etape === 3 && gestes && v?.lignes.length ? t("revoir") : t(`suite.${(etape - 1) as 0 | 1 | 2}`)}
            </button>
          </div>
        </>
      )}
    </CoqueProf>
  );
}

/** Aucune colonne ne garde ce choix encore : la vraie page dit que seule « La même pour tous » marche. */
function Difficulte({ reel }: { reel: boolean }) {
  const t = useTranslations("ia.StudioIA");
  return (
    <>
      <label className={css.champ}>
        {t("difficulte")}
        <select defaultValue={reel ? "meme" : "adaptee"} className={css.choix}>
          <option value="adaptee" disabled={reel}>
            {t("adaptee")}
          </option>
          <option value="meme">{t("meme")}</option>
        </select>
      </label>
      {reel ? <Texte gris>{t("adapteeBientot")}</Texte> : null}
    </>
  );
}
