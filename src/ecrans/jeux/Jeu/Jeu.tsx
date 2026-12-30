"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePret, useReglages } from "@/ecrans/eleve/Espace";
import { lire } from "@/ecrans/eleve/voix";
import { habillageDe } from "@/jeux/habillage";
import type { Message, Retour } from "@/jeux/moteur";
import type { DonneesIntro, EtatPartie, Lieu, Refus } from "@/jeux/partie";
import { plateauDe } from "@/jeux/plateaux";
import { sonner } from "@/jeux/sons";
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

export interface PropsJeu {
  lieu: Lieu;
  intro: DonneesIntro;
  /** Partie déjà ouverte : une maquette de /ref. */
  depart?: { partie: EtatPartie; plateau?: unknown };
}

export function Jeu({ lieu, intro, depart }: PropsJeu) {
  const t = useTranslations("jeux.Partie");
  const g = useTranslations("jeux.Monde.guide");
  const { reglages } = useReglages();
  const pret = usePret();
  const [partie, setPartie] = useState<EtatPartie | null>(depart?.partie ?? null);
  const [suivante, setSuivante] = useState<EtatPartie | null>(null);
  const [geste, setGeste] = useState<Geste | null>(null);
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
  const entree = plateauDe(intro.modele);
  const phase = !partie ? "intro" : partie.etat === "finie" ? "fin" : "jeu";

  // Changer de phase retire le bouton touché : le clavier et le lecteur d'écran repartent du nouveau titre.
  const avant = useRef(phase);
  useEffect(() => {
    if (avant.current !== phase) {
      titre.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    avant.current = phase;
  }, [phase]);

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
      () => ouvrir({ ...lieu, ...(recommencer ? { recommencer } : {}) }),
      (r) => {
        if (r.etat !== "en_cours" && r.etat !== "finie") return setRefus(r.etat);
        if (reste !== null && r.seq === 0 && !enCours) setReste(Math.max(0, reste - 1));
        setEnCours(false);
        setSuivante(null);
        setGeste(null);
        setPartie(r);
      },
    );

  function jouerGeste(p: EtatPartie, x: Geste) {
    setGeste(x);
    void envoyer(
      () => jouer({ partie: p.partie, seq: p.seq, geste: x }),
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
  const enTete = (
    <header className={phase === "jeu" ? base.enteteJeu : css.entete}>
      <Aller href={route("Monde")} className={cx(base.retour, css.lien)}>
        {t("retour")}
      </Aller>
      <h1 ref={phase === "jeu" ? titre : undefined} tabIndex={-1} className={cx(phase === "jeu" ? base.titreJeu : css.titre, css.cible)}>
        {intro.titre}
      </h1>
      {phase === "jeu" ? null : <Ecouter texte={partie ? null : regleDe(t, intro.modele)} />}
      <div className={phase === "jeu" ? base.points : css.points}>{t("points", { nombre: points })}</div>
    </header>
  );
  const alerte = souci ? (
    <div role="alert" className={css.souci}>
      <span>{souci.cle === "attends" ? t("souci.attends", { minutes: souci.minutes }) : t(`souci.${souci.cle}`)}</span>
      {souci.cle === "session" ? (
        <Aller href={route("CptEleve")} className={css.souciAction}>
          {t("entrer")}
        </Aller>
      ) : souci.cle === "fermee" ? (
        <Aller href={route("Monde")} className={css.souciAction}>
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
      <div className={cx(base.monde, css.jeu)}>
        <div className={base.fond} style={{ background: h.fond }} />
        {h.decor}
        {enTete}
        <div className={cx(base.guide, css.guide)}>
          <Briko etiquette={t("briko")} />
          <p aria-live="polite" className={base.bulle} data-lire="">
            <Bulle retour={partie.retour} accueil={partie.accueil} intro={intro} tenir={entree.tenir === true} dire={(m, explication) => dire(g, m, explication)} />
          </p>
        </div>
        {alerte}
        <main aria-busy={occupe} className={base.plateau}>
          <Plateau
            vue={partie.vue}
            retour={partie.retour}
            geste={geste}
            occupe={occupe}
            tenu={suivante !== null}
            continuer={continuer}
            architect={intro.architect}
            depart={depart?.plateau}
            envoyer={(x, o) => {
              if (!verrou.current) jouerGeste(partie, x);
              else if (o?.file) file.current = x;
            }}
          />
        </main>
      </div>
    );
  }

  return (
    <div className={css.cadre} style={{ background: h.fond, color: h.encre }}>
      {h.decor}
      {enTete}
      {phase === "fin" && partie?.fin ? (
        <main className={css.milieu}>
          <div className={css.fin}>
            <MaisonAgrandie etiquette={t("maisonAgrandie")} />
            <h2 ref={titre} tabIndex={-1} className={cx(css.grand, css.cible)} data-lire="">
              {partie.fin.briques ? t("gain", { nombre: partie.fin.briques }) : t("gainRien")}
            </h2>
            <p className={css.bilan} data-lire="">
              {t("bilan", { points: partie.points, max: partie.fin.max })}
            </p>
            {partie.fin.retenir ? (
              <p className={css.retenir} data-lire="">
                <strong>{t("retenir")} </strong>
                {partie.fin.retenir}
              </p>
            ) : null}
            {alerte}
            <div className={css.actions}>
              {reste === 0 ? null : (
                <button type="button" onClick={() => void commencer()} disabled={occupe} className={css.rejouer}>
                  {t("rejouer")}
                </button>
              )}
              <Aller href={route("Monde")} className={cx(css.autre, css.lien)}>
                {t("autreIle")}
              </Aller>
            </div>
          </div>
        </main>
      ) : (
        <Intro intro={intro} enCours={enCours} occupe={occupe || !pret} titreRef={titre} ile={h.ile} fond={h.fond} alerte={alerte} commencer={(r) => void commencer(r)} />
      )}
    </div>
  );
}

type TPartie = ReturnType<typeof useTranslations<"jeux.Partie">>;
type TGuide = ReturnType<typeof useTranslations<"jeux.Monde.guide">>;
const JEUX = ["mots", "quiz", "calcul", "tri", "paires", "phrase", "frise", "carte"] as const;
const cleDe = (modele: string) => JEUX.find((x) => x === modele) ?? "quiz";
const regleDe = (t: TPartie, modele: string) => t(`jeux.${cleDe(modele)}.regle`);

/** Le message du guide, puis l'explication quand le message ne la contient pas déjà. */
function dire(g: TGuide, m: Message, explication = ""): string {
  if (m.cle === "faux") return g("faux", { explication }).trim();
  return [g(m.cle, m.valeurs as never), explication].filter(Boolean).join(" ");
}

function Bulle({ retour, accueil, intro, tenir, dire: phrase }: { retour: Retour | null; accueil: Message | null; intro: DonneesIntro; tenir: boolean; dire: (m: Message, explication?: string) => string }) {
  const t = useTranslations("jeux.Partie");
  const m = useTranslations("jeux.Monde.jeux");
  if (retour) return `${phrase(retour.message, retour.explication)}${tenir && retour.ton === "faux" ? ` ${t("encore")}` : ""}`;
  if (accueil) return phrase(accueil);
  const cle = cleDe(intro.modele);
  // Les jeux d'Architect gardent la consigne de leur maquette. « Chaque mère et son petit » n'irait pas au jeu d'un enseignant.
  if (intro.architect && cle !== "frise" && cle !== "carte") return m(`${cle === "quiz" ? "phare" : cle}.consigne`);
  return t(`jeux.${cle}.consigne`);
}

/** Lit la consigne, même quand la lecture automatique est éteinte. `null` : ce que montre l'écran. */
function Ecouter({ texte }: { texte: string | null }) {
  const t = useTranslations("jeux.Partie");
  const [muet, setMuet] = useState(false);
  const ecouter = async () => {
    const dit = texte ?? [...document.querySelectorAll<HTMLElement>("main [data-lire]")].map((x) => x.innerText).join(". ");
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

function Intro({ intro, enCours, occupe, titreRef, ile, fond, alerte, commencer }: { intro: DonneesIntro; enCours: boolean; occupe: boolean; titreRef: React.RefObject<HTMLHeadingElement | null>; ile: ReactNode; fond: string; alerte: ReactNode; commencer: (recommencer?: boolean) => void }) {
  const t = useTranslations("jeux.Partie");
  const [mode, setMode] = useState<(typeof MODES)[number]>("seul");
  const matiere = t.has(`matieres.${intro.matiere}` as "matieres.francais") ? t(`matieres.${intro.matiere}` as "matieres.francais") : null;
  return (
    <main className={css.milieu}>
      <div className={css.intro}>
        <div className={css.ile} style={{ background: fond }}>
          <div className={css.boite}>{ile}</div>
        </div>
        <div className={css.texte}>
          <h2 ref={titreRef} tabIndex={-1} className={cx(css.grand, css.cible)}>
            {intro.titre}
          </h2>
          <p className={css.regle} data-lire="">
            {regleDe(t, intro.modele)}
          </p>
          {matiere ? <p className={css.info}>{intro.minutes ? t("info", { matiere, minutes: intro.minutes }) : t("infoSansTemps", { matiere })}</p> : null}
          {enCours ? (
            <p className={css.regle} data-lire="">
              {t("enCours")}
            </p>
          ) : intro.defi && intro.defi.reste !== null ? (
            <p className={css.regle}>{t("essais", { reste: intro.defi.reste })}</p>
          ) : null}
          <div role="group" aria-label={t("facon")} className={css.modes}>
            {MODES.map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={css.mode}>
                {t(`modes.${m}`)}
              </button>
            ))}
          </div>
          <div aria-live="polite">{mode === "seul" ? null : <Texte taille={17}>{t(`modesInfo.${mode}`)}</Texte>}</div>
          {alerte}
          <button type="button" disabled={occupe || mode !== "seul"} onClick={() => commencer()} className={css.commencer}>
            {t(enCours ? "reprendre" : "commencer")}
          </button>
          {enCours && !intro.defi ? (
            <button type="button" disabled={occupe || mode !== "seul"} onClick={() => commencer(true)} className={css.rejouer}>
              {t("recommencer")}
            </button>
          ) : null}
        </div>
      </div>
    </main>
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
