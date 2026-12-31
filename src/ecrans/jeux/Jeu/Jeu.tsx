"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePret, useReglages } from "@/ecrans/eleve/Espace";
import { lire } from "@/ecrans/eleve/voix";
import { habillageDe } from "@/jeux/habillage";
import type { Message, Retour } from "@/jeux/moteur";
import type { DonneesIntro, EtatPartie, GesteRefuse, Lieu, Refus } from "@/jeux/partie";
import type { Etapes } from "@/jeux/plateau";
import { plateauDe } from "@/jeux/plateaux";
import { sonner } from "@/jeux/sons";
import { usePresence } from "@/jeux/usePresence";
import { route } from "@/routes";
import { jouer, ouvrir } from "@/server/actions/jeux";
import { Aller, Briko, cx, Texte } from "@/ui";
import base from "../Monde/Monde.module.css";
import { MaisonAgrandie } from "../Monde/dessins";
import css from "./Jeu.module.css";

// Une partie, du bouton « Commencer » à la maison agrandie, pour tous les jeux : JeuIntro, le plateau, puis JeuFin.
// L'écran ne corrige rien et ne compte rien : il envoie un geste, il montre ce que le serveur répond.

type Geste = Record<string, unknown>;
type Souci = { cle: "reseau" | "fermee" | "session" | "panne" | "entretien" } | { cle: "attends"; minutes: number };
const MODES = ["seul", "equipe", "tableau"] as const;
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Plus long, on le dit à l'élève au lieu de le faire attendre en silence. */
const ATTENTE_MAX = 3000;

type Rendu<R> = Promise<{ etat: string; donnees?: R; attendreSecondes?: number }>;
/** Un jeu à essayer sans compte (`src/jeux/essai.ts`) : il se corrige dans la page, rien ne part au serveur. */
export interface Essai {
  ouvrir: (d: Lieu & { recommencer?: boolean }) => Rendu<EtatPartie | Refus>;
  jouer: (d: { partie: string; seq: number; geste: Geste }) => Rendu<EtatPartie | GesteRefuse | Refus>;
  /** Où mènent les sorties : jamais un écran privé. */
  sortie: string;
  /** Une vraie partie, sans réseau : elle a sa page à elle, et ne se joue qu'une fois. */
  horsLigne?: true;
}

export interface PropsJeu {
  lieu: Lieu;
  intro: DonneesIntro;
  /** Montré dans une page publique : ses titres et ses zones laissent la place à ceux de la page. */
  essai?: Essai;
  /** Partie déjà ouverte : une maquette de /ref. */
  depart?: { partie: EtatPartie; plateau?: unknown };
}

export function Jeu({ lieu, intro, essai, depart }: PropsJeu) {
  const t = useTranslations("jeux.Partie");
  const g = useTranslations("jeux.Monde.guide");
  const { reglages } = useReglages();
  const pret = usePret();
  const [partie, setPartie] = useState<EtatPartie | null>(depart?.partie ?? null);
  const [suivante, setSuivante] = useState<EtatPartie | null>(null);
  const [geste, setGeste] = useState<Geste | null>(null);
  /** Ce que le plateau fait dire au guide, valable jusqu'au prochain geste compté. */
  const [dit, setDit] = useState<{ seq: number; message: Message } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [souci, setSouci] = useState<Souci | null>(null);
  const [refus, setRefus] = useState<Refus["etat"] | null>(null);
  const [enCours, setEnCours] = useState(intro.enCours);
  const [reste, setReste] = useState(intro.defi?.reste ?? null);
  // Le dernier envoi, pour « Réessayer », et un geste fait pendant qu'il était en route.
  const envoi = useRef<(() => Promise<void>) | null>(null);
  const file = useRef<Geste | null>(null);
  const verrou = useRef(false);
  const titre = useRef<HTMLHeadingElement>(null);
  const integre = essai !== undefined && !essai.horsLigne;
  const entree = plateauDe(intro.modele);
  const { etat: presence } = usePresence(partie?.equipe?.id ?? null, null);
  const phase = !partie ? "intro" : partie.etat === "finie" ? "fin" : "jeu";

  // Changer de phase retire le bouton touché : le clavier et le lecteur d'écran repartent du nouveau titre.
  const avant = useRef(phase);
  useEffect(() => {
    if (avant.current !== phase) {
      titre.current?.focus({ preventScroll: true });
      // Dans une page publique, le haut du jeu n'est pas le haut de la page.
      if (integre) titre.current?.scrollIntoView({ block: "center" });
      else window.scrollTo(0, 0);
    }
    avant.current = phase;
  }, [phase, integre]);

  // Finale : au bout du temps, le serveur ferme la partie et donne le bilan. Aucun chronomètre ne défile devant l'élève.
  const [id, ferme] = [partie?.partie, partie?.etat === "en_cours" ? partie.ferme : undefined];
  const auBout = useRef<() => void>(() => {});
  useEffect(() => {
    auBout.current = () => void commencer();
  });
  useEffect(() => {
    if (!id || ferme === undefined) return;
    const m = setTimeout(() => auBout.current(), ferme + 1500);
    return () => clearTimeout(m);
  }, [id, ferme]);

  /** Envoie, et garde de quoi recommencer. Une coupure ne perd rien : le geste porte son numéro, le serveur ne le compte qu'une fois. */
  async function envoyer<R extends { etat: string }>(demander: () => Promise<{ etat: string; donnees?: R; attendreSecondes?: number }>, recevoir: (r: R) => void) {
    if (verrou.current) return;
    verrou.current = true;
    setOccupe(true);
    setSouci(null);
    envoi.current = () => envoyer(demander, recevoir);
    try {
      for (let essai = 0; ; essai++) {
        const r = await demander();
        const d = r.donnees;
        if (r.etat === "ok" && d) {
          if ("attendre" in d && typeof d.attendre === "number") {
            if (d.attendre <= ATTENTE_MAX && essai < 5) {
              await attendre(d.attendre + 20);
              continue;
            }
            setSouci({ cle: "attends", minutes: Math.max(1, Math.ceil(d.attendre / 60_000)) });
          } else recevoir(d);
        } else if (r.etat === "bloque") setSouci({ cle: "attends", minutes: Math.max(1, Math.ceil((r.attendreSecondes ?? 60) / 60)) });
        else if (r.etat === "session") setSouci({ cle: "session" });
        else if (r.etat === "entretien") setSouci({ cle: "entretien" });
        else setSouci({ cle: r.etat === "refuse" ? "fermee" : "panne" });
        // Sans réponse et sans erreur, une redirection est en cours.
        return;
      }
    } catch {
      setSouci({ cle: "reseau" });
    } finally {
      verrou.current = false;
      setOccupe(false);
    }
  }

  const commencer = (recommencer = false) =>
    envoyer(
      () => (essai?.ouvrir ?? ouvrir)({ ...lieu, ...(recommencer ? { recommencer } : {}) }),
      (r) => {
        if (r.etat !== "en_cours" && r.etat !== "finie") return setRefus(r.etat);
        if (reste !== null && r.seq === 0 && !enCours) setReste(Math.max(0, reste - 1));
        setEnCours(false);
        setSuivante(null);
        setGeste(null);
        setDit(null);
        setPartie(r);
      },
    );

  function jouerGeste(p: EtatPartie, x: Geste) {
    setGeste(x);
    void envoyer(
      () => (essai?.jouer ?? jouer)({ partie: p.partie, seq: p.seq, geste: x }),
      (r) => {
        if (r.etat === "absent" || r.etat === "ferme" || r.etat === "epuise") return setSouci({ cle: "fermee" });
        if (r.etat !== "en_cours" && r.etat !== "finie") return;
        if (reglages.sons && r.retour && r.retour.ton !== "neutre") sonner(r.etat === "finie" ? "fin" : r.retour.ton);
        if (entree?.tenir && r.retour?.ton === "juste") {
          // La bonne réponse reste affichée jusqu'à « Continuer ».
          setSuivante(r);
          setPartie({ ...p, seq: r.seq, points: r.points, retour: r.retour });
        } else setPartie(r);
        const encore = file.current;
        file.current = null;
        if (encore && r.etat === "en_cours") setTimeout(() => jouerGeste(r, encore));
      },
    );
  }
  const continuer = () => {
    if (!suivante) return;
    setGeste(null);
    setPartie({ ...suivante, retour: null });
    setSuivante(null);
  };

  if (refus) return <Ferme refus={refus} titreRef={titre} modele={intro.modele} defi={intro.defi !== null} />;

  const h = habillageDe(intro.modele);
  const points = partie?.points ?? 0;
  const arcade = phase === "jeu" && entree?.arcade === true;
  const enteteMonde = phase === "jeu" && !arcade;
  // Dans une page publique, la page a déjà son titre et sa zone principale.
  const [Entete, Contenu, Titre, SousTitre] = integre ? (["div", "div", "h2", "h3"] as const) : (["header", "main", "h1", "h2"] as const);
  const sortie = essai?.sortie ?? (lieu.equipe ? route("ElvEquipe", { id: lieu.equipe }) : lieu.tournoi ? route("ElvTournoi") : route(entree?.arcade ? "Arcade" : "Monde"));
  const versIles = t(essai ? (integre ? "tousLesJeux" : "versHors") : lieu.equipe ? "versEquipe" : lieu.tournoi ? "versTournoi" : "retour");
  const enTete = (
    <Entete className={enteteMonde ? base.enteteJeu : css.entete}>
      <Aller href={sortie} className={cx(base.retour, css.lien)}>
        {versIles}
      </Aller>
      <Titre ref={phase === "jeu" ? titre : undefined} tabIndex={-1} className={cx(enteteMonde ? base.titreJeu : css.titre, css.cible)}>
        {intro.titre}
      </Titre>
      {arcade && partie ? <Pas {...(partie.vue as Etapes)} tenu={suivante !== null} clair={h.encre === "#141B3D"} /> : null}
      {enteteMonde ? null : <Ecouter texte={partie ? null : regleDe(t, intro)} />}
      <div className={enteteMonde ? base.points : css.points}>{t("points", { nombre: points })}</div>
    </Entete>
  );
  const alerte = souci ? (
    <div role="alert" className={css.souci}>
      <span>{souci.cle === "attends" ? t("souci.attends", { minutes: souci.minutes }) : t(`souci.${souci.cle}`)}</span>
      {souci.cle === "session" ? (
        <Aller href={route("CptEleve")} className={css.souciAction}>
          {t("entrer")}
        </Aller>
      ) : souci.cle === "fermee" ? (
        <Aller href={sortie} className={css.souciAction}>
          {t("autreIle")}
        </Aller>
      ) : (
        <button type="button" onClick={() => void envoi.current?.()} className={css.souciAction}>
          {t("reessayer")}
        </button>
      )}
    </div>
  ) : null;

  if (phase === "jeu" && partie && entree) {
    const { Plateau } = entree;
    return (
      <div className={arcade ? css.cadre : base.monde} style={arcade ? { background: h.fond, color: h.encre } : undefined}>
        {arcade ? null : <div className={base.fond} style={{ background: h.fond }} />}
        {h.decor}
        {enTete}
        <div className={cx(base.guide, css.guide)} data-arcade={arcade || undefined}>
          <Briko etiquette={t("briko")} taille={arcade ? 66 : undefined} />
          <p aria-live="polite" className={base.bulle} data-lire="">
            {dit?.seq === partie.seq ? dire(g, dit.message) : <Bulle retour={partie.retour} accueil={partie.accueil} intro={intro} passer={entree.passer === true} dire={(m, explication) => dire(g, m, explication)} />}
          </p>
        </div>
        {alerte}
        <Contenu aria-busy={occupe} className={cx(base.plateau, arcade && css.plateau)}>
          <Plateau
            vue={partie.vue}
            retour={partie.retour}
            geste={geste}
            occupe={occupe}
            tenu={suivante !== null}
            continuer={continuer}
            architect={intro.architect}
            titre={intro.titre}
            dire={(message) => setDit({ seq: partie.seq, message })}
            depart={depart?.plateau}
            equipe={partie.equipe ? (presence?.membres.length ? presence.membres : partie.equipe.membres) : undefined}
            envoyer={(x, o) => {
              if (!verrou.current) jouerGeste(partie, x);
              else if (o?.file) file.current = x;
            }}
          />
        </Contenu>
      </div>
    );
  }

  const retenir = partie?.fin?.retenir ?? (partie?.fin?.libre ? phraseARetenir(t, intro) : null);
  return (
    <div className={css.cadre} style={{ background: h.fond, color: h.encre }}>
      {h.decor}
      {enTete}
      {phase === "fin" && partie?.fin ? (
        <Contenu className={css.milieu}>
          <div className={css.fin}>
            <MaisonAgrandie etiquette={t("maisonAgrandie")} />
            <SousTitre ref={titre} tabIndex={-1} className={cx(css.grand, css.cible)} data-lire="">
              {partie.fin.briques ? t("gain", { nombre: partie.fin.briques }) : t("gainRien")}
            </SousTitre>
            <p className={css.bilan} data-lire="">
              {t("bilan", { points: partie.points, max: partie.fin.max })}
            </p>
            {retenir ? (
              <p className={css.retenir} data-lire="">
                <strong>{t("retenir")} </strong>
                {retenir}
              </p>
            ) : null}
            {alerte}
            <div className={css.actions}>
              {reste === 0 || lieu.finale || essai?.horsLigne ? null : (
                <button type="button" onClick={() => void commencer()} disabled={occupe} className={css.rejouer}>
                  {t("rejouer")}
                </button>
              )}
              <Aller href={sortie} className={cx(css.autre, css.lien)}>
                {essai || lieu.equipe || lieu.tournoi ? versIles : t("autreIle")}
              </Aller>
            </div>
          </div>
        </Contenu>
      ) : (
        <Intro Contenu={Contenu} SousTitre={SousTitre} intro={intro} enCours={enCours} occupe={occupe || !pret} titreRef={titre} ile={h.ile} fond={h.fond} alerte={alerte} commencer={(r) => void commencer(r)} />
      )}
    </div>
  );
}

type TPartie = ReturnType<typeof useTranslations<"jeux.Partie">>;
type TGuide = ReturnType<typeof useTranslations<"jeux.Monde.guide">>;
const JEUX = ["mots", "quiz", "calcul", "tri", "paires", "phrase", "lettres", "bingo", "cartes", "trous", "frise", "carte", "enquete"] as const;
const cleDe = (modele: string) => JEUX.find((x) => x === modele) ?? "quiz";
/** « Calcule la boule » n'irait pas au bingo d'un enseignant de français : ces jeux ont aussi une phrase plus générale. */
type Phrase = "regle" | "consigne";
function phraseDe(t: TPartie, quoi: Phrase, { modele, architect }: Pick<DonneesIntro, "modele" | "architect">): string {
  const cle = `jeux.${cleDe(modele)}.${quoi}` as `jeux.${(typeof JEUX)[number]}.${Phrase}`;
  const classe = `${cle}Classe` as "jeux.bingo.regleClasse";
  return !architect && t.has(classe) ? t(classe) : t(cle);
}
const regleDe = (t: TPartie, intro: Pick<DonneesIntro, "modele" | "architect">) => phraseDe(t, "regle", intro);
/** « À retenir » d'un jeu d'Architect dont le contenu n'a pas d'explication. */
function phraseARetenir(t: TPartie, { modele, architect }: DonneesIntro): string | null {
  const cle = `jeux.${cleDe(modele)}.retenir` as "jeux.frise.retenir";
  return architect && t.has(cle) ? t(cle) : null;
}

/** Le message du guide, puis l'explication quand le message ne la contient pas déjà. */
function dire(g: TGuide, m: Message, explication = ""): string {
  if (m.cle === "faux") return g("faux", { explication }).trim();
  return [g(m.cle, m.valeurs as never), explication].filter(Boolean).join(" ");
}

function Bulle({ retour, accueil, intro, passer, dire: phrase }: { retour: Retour | null; accueil: Message | null; intro: DonneesIntro; passer: boolean; dire: (m: Message, explication?: string) => string }) {
  const t = useTranslations("jeux.Partie");
  const m = useTranslations("jeux.Monde.jeux");
  if (retour) return `${phrase(retour.message, retour.explication)}${passer && retour.ton === "faux" ? ` ${t("encore")}` : ""}`;
  if (accueil) return phrase(accueil);
  const cle = cleDe(intro.modele);
  // Les jeux d'Architect gardent la consigne de leur maquette. « Chaque mère et son petit » n'irait pas au jeu d'un enseignant.
  if (intro.architect && (cle === "mots" || cle === "quiz" || cle === "calcul" || cle === "tri" || cle === "paires" || cle === "phrase")) return m(`${cle === "quiz" ? "phare" : cle}.consigne`);
  return phraseDe(t, "consigne", intro);
}

/** Les étapes réussies d'un jeu de l'archipel du savoir. */
function Pas({ fait, total, tenu, clair }: Etapes & { tenu: boolean; clair: boolean }) {
  const t = useTranslations("jeux.Partie");
  const n = Math.min(total, fait + (tenu ? 1 : 0));
  return (
    <div role="img" aria-label={t("pas", { fait: n, total })} className={css.pas} data-clair={clair || undefined} data-serre={total > 8 || undefined}>
      {Array.from({ length: total }, (_, k) => (
        <span key={k} data-fait={k < n || undefined} />
      ))}
    </div>
  );
}

/** Lit la consigne, même quand la lecture automatique est éteinte. `null` : ce que montre l'écran. */
function Ecouter({ texte }: { texte: string | null }) {
  const t = useTranslations("jeux.Partie");
  const [muet, setMuet] = useState(false);
  const ecouter = async () => {
    const dit = texte ?? [...document.querySelectorAll<HTMLElement>("[data-lire]")].map((x) => x.innerText).join(". ");
    setMuet((await lire(dit)) === "sans_voix");
  };
  return (
    <>
      <button type="button" onClick={() => void ecouter()} aria-label={t("ecouter")} className={css.ecouter}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#141B3D" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9H8L13 5V19L8 15H4Z" fill="#141B3D" />
          <path d="M16 9Q18 12 16 15M19 6Q23 12 19 18" />
        </svg>
      </button>
      {muet ? (
        <p role="status" className={css.muet}>
          {t("sansVoix")}
        </p>
      ) : null}
    </>
  );
}

function Intro({ Contenu, SousTitre, intro, enCours, occupe, titreRef, ile, fond, alerte, commencer }: { Contenu: "main" | "div"; SousTitre: "h2" | "h3"; intro: DonneesIntro; enCours: boolean; occupe: boolean; titreRef: React.RefObject<HTMLHeadingElement | null>; ile: ReactNode; fond: string; alerte: ReactNode; commencer: (recommencer?: boolean) => void }) {
  const t = useTranslations("jeux.Partie");
  const [mode, setMode] = useState<(typeof MODES)[number]>("seul");
  const matiere = t.has(`matieres.${intro.matiere}` as "matieres.francais") ? t(`matieres.${intro.matiere}` as "matieres.francais") : null;
  return (
    <Contenu className={css.milieu}>
      <div className={css.intro}>
        <div className={css.ile} style={{ background: fond }}>
          <div className={css.boite}>{ile}</div>
        </div>
        <div className={css.texte}>
          <SousTitre ref={titreRef} tabIndex={-1} className={cx(css.grand, css.cible)}>
            {intro.titre}
          </SousTitre>
          <p className={css.regle} data-lire="">
            {regleDe(t, intro)}
          </p>
          {matiere ? <p className={css.info}>{intro.minutes ? t("info", { matiere, minutes: intro.minutes }) : t("infoSansTemps", { matiere })}</p> : null}
          {enCours ? (
            <p className={css.regle} data-lire="">
              {t("enCours")}
            </p>
          ) : intro.defi && intro.defi.reste !== null ? (
            <p className={css.regle}>{t("essais", { reste: intro.defi.reste })}</p>
          ) : null}
          {intro.choisi ? (
            intro.choisi === "equipe" ? null : (
              <Texte taille={17}>{t(intro.choisi)}</Texte>
            )
          ) : (
            <>
              <div role="group" aria-label={t("facon")} className={css.modes}>
                {MODES.map((m) => (
                  <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={css.mode}>
                    {t(`modes.${m}`)}
                  </button>
                ))}
              </div>
              <div aria-live="polite">{mode === "seul" ? null : <Texte taille={17}>{t(`modesInfo.${mode === "equipe" && intro.equipe !== undefined ? (intro.equipe ? "avecEquipe" : "sansEquipe") : mode}`)}</Texte>}</div>
            </>
          )}
          {alerte}
          {mode === "equipe" && intro.equipe ? (
            <Aller href={route("ElvEquipe", { id: intro.equipe })} className={cx(css.commencer, css.lien, css.versEquipe)}>
              {t("monEquipe")}
            </Aller>
          ) : (
            <button type="button" disabled={occupe || mode !== "seul"} onClick={() => commencer()} className={css.commencer}>
              {t(enCours ? "reprendre" : "commencer")}
            </button>
          )}
          {enCours && !intro.defi && intro.choisi !== "finale" ? (
            <button type="button" disabled={occupe || mode !== "seul"} onClick={() => commencer(true)} className={css.rejouer}>
              {t("recommencer")}
            </button>
          ) : null}
        </div>
      </div>
    </Contenu>
  );
}

/** Un jeu qui ne s'ouvre pas, dit simplement, avec une sortie. */
export function Ferme({ refus, modele, defi, titreRef }: { refus: Refus["etat"]; modele: string; defi: boolean; titreRef?: React.RefObject<HTMLHeadingElement | null> }) {
  const t = useTranslations("jeux.Partie");
  const h = habillageDe(modele);
  return (
    <div className={css.cadre} style={{ background: h.fond, color: h.encre }}>
      {h.decor}
      <main className={cx(css.milieu, css.haut)}>
        <div className={css.fin}>
          <h1 ref={titreRef} tabIndex={-1} className={cx(css.grand, css.cible)} data-lire="">
            {t(`refus.${refus}.titre`)}
          </h1>
          <p className={css.bilan} data-lire="">
            {t(`refus.${refus}.texte`)}
          </p>
          <div className={css.actions}>
            <Aller href={route(defi ? "ElvClasses" : "Monde")} className={cx(css.autre, css.lien)}>
              {t(defi ? "versClasses" : "autreIle")}
            </Aller>
          </div>
        </div>
      </main>
    </div>
  );
}
