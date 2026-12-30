"use client";

import { useTranslations } from "next-intl";
import { Fragment, useState, type ReactNode } from "react";
import { route } from "@/routes";
import { Aller, BoutonsEleve, Briko, Icone, Portrait, Texte, type Personnage } from "@/ui";
import { jeu, type IdJeu } from "./demonstration";
import { CielCarte, Collines, Ile, MaisonAgrandie, PortraitJoueur, Brique, SceneJeu } from "./dessins";
import { Plateau } from "./Plateau";
import { briquesGagnees, commencer, departDe, ILES_JOUABLES, pointsPossibles, type Depart, type Partie } from "./partie";
import css from "./Monde.module.css";

/** L'accueil d'un vrai élève : ses îles et sa mission mènent aux vrais jeux, rien ne se joue dans cette page. */
export interface ReelMonde {
  personnage: Personnage;
  /** De 0 à 100, vers le niveau suivant. */
  avance: number;
  /** Sa classe, pour l'île de la classe. */
  classe: string | null;
  mission: { classe: string; texte: string; lien: string } | null;
  /** Îles dont le modèle est retiré par l'équipe : elles ne sont pas montrées. */
  fermees?: readonly string[];
}
/** Où mène chaque île. « eau » est l'île de la classe. */
const VERS = { mots: "JeuMots", calcul: "JeuCalcul", paires: "JeuPaires", tri: "JeuTri", phrase: "JeuPhrase", phare: "JeuPhare", eau: "ElvClasses" } as const;

type Props = {
  joueur: { prenom: string; niveau: number; briques: number };
  /** Mission de démonstration. Sans objet avec `reel`. */
  mission?: { classe: string; texte: string; jeu: IdJeu };
  reel?: ReelMonde;
  /** Partie déjà en cours à l'ouverture. Par défaut, la carte des îles. */
  depart?: Depart;
  /** Monde est montré dans une autre page : ses titres ne sont plus des h1 ni son contenu un `main`. */
  integre?: boolean;
};

const MENU = [
  { ecran: "ElvMaison", icone: "maison", texte: "maMaison" },
  { ecran: "ElvClasses", icone: "ecole", texte: "mesClasses" },
  { ecran: "ElvTournoi", icone: "trophee", texte: "tournois" },
  { ecran: "ElvProfil", icone: "personne", texte: "moi" },
] as const;

export function Monde({ joueur, mission, reel, depart = "carte", integre }: Props) {
  const t = useTranslations("jeux.Monde");
  const [partie, setPartie] = useState<Partie | null>(() => departDe(depart));
  const [briques, setBriques] = useState(joueur.briques + (depart === "fin" ? 8 : 0));
  const Entete = integre ? "div" : "header";
  const Contenu = integre ? "div" : "main";
  const Titre = integre ? "h2" : "h1";
  const SousTitre = integre ? "h3" : "h2";

  function changer(suite: Partie) {
    if (suite.finie && !partie?.finie) setBriques(briques + briquesGagnees(suite.score));
    setPartie(suite);
  }

  if (!partie) {
    return (
      <div className={css.monde}>
        <CielCarte />
        <Entete className={css.entete}>
          <div className={css.joueur}>
            {reel ? <Portrait taille={56} personnage={reel.personnage} etiquette={t("avatar", { prenom: joueur.prenom })} /> : <PortraitJoueur etiquette={t("avatar", { prenom: joueur.prenom })} />}
            <div className={css.niveau}>
              <strong className={css.nomJoueur}>{t("niveau", { prenom: joueur.prenom, niveau: joueur.niveau })}</strong>
              <div className={css.jauge}>
                <div className={css.jaugePleine} style={{ width: `${reel ? reel.avance : Math.min(100, (briques - 200) / 2)}%` }} />
              </div>
            </div>
          </div>
          <div className={css.briques}>
            <Brique />
            {t("briques", { nombre: briques })}
          </div>
          <nav aria-label={t("principale")} className={css.menu}>
            {MENU.map((m) => (
              <Aller key={m.ecran} href={route(m.ecran)} className={css.entree}>
                <Icone nom={m.icone} />
                {t(m.texte)}
              </Aller>
            ))}
            <BoutonsEleve />
          </nav>
        </Entete>
        <Contenu className={css.carte}>
          <div className={css.haut}>
            <Titre className={css.titre} data-lire="">{t("ouJouer")}</Titre>
            <Aller href={route("Arcade")} className={css.archipel}>
              {t("archipel")}
            </Aller>
          </div>
          <div className={css.iles}>
            {ILES_JOUABLES.map((id) => {
              const classe = reel ? reel.classe : (mission?.classe ?? "");
              if ((id === "eau" && classe === null) || reel?.fermees?.includes(id)) return null;
              const dedans = (
                <>
                  <Ile nom={id} />
                  <strong className={css.nomIle}>{t(`iles.${id}.nom`)}</strong>
                  {reel && id === "eau" ? t("defisDe", { classe: classe ?? "" }) : t(`iles.${id}.detail`, { classe: classe ?? "" })}
                </>
              );
              return reel ? (
                <Aller key={id} href={route(VERS[id])} className={`${css.ile} ${css.ileLien}`}>
                  {dedans}
                </Aller>
              ) : (
                <button key={id} type="button" onClick={() => setPartie(commencer(id))} className={css.ile}>
                  {dedans}
                </button>
              );
            })}
            <button type="button" disabled className={css.ile}>
              <Ile nom="observatoire" />
              <strong className={css.nomIle}>{t("iles.observatoire.nom")}</strong>
              {t("iles.observatoire.detail")}
            </button>
          </div>
          {reel ? (
            reel.mission ? (
              <Mission classe={reel.mission.classe} texte={reel.mission.texte}>
                <Aller href={reel.mission.lien} className={`${css.partir} ${css.partirLien}`}>
                  {t("partir")}
                </Aller>
              </Mission>
            ) : null
          ) : mission ? (
            <Mission classe={mission.classe} texte={mission.texte}>
              <button type="button" onClick={() => setPartie(commencer(mission.jeu))} className={css.partir}>
                {t("partir")}
              </button>
            </Mission>
          ) : null}
        </Contenu>
      </div>
    );
  }

  const g = jeu(partie.id);
  const { cle, valeurs } = partie.message;
  const morceaux = { nombre: briquesGagnees(partie.score), score: partie.score, max: pointsPossibles(partie.id) };
  return (
    <div className={css.monde}>
      <div className={css.fond} style={{ background: g.fond }} />
      <Collines loin={g.loin} proche={g.proche} />
      <SceneJeu jeu={partie.id} />
      <Entete className={css.enteteJeu}>
        <button type="button" onClick={() => setPartie(null)} className={css.retour}>
          {t("retour")}
        </button>
        <Titre className={css.titreJeu}>{t(`jeux.${partie.id}.titre`)}</Titre>
        <div className={css.points}>{t("points", { score: partie.score })}</div>
      </Entete>
      <div className={css.guide}>
        <Briko etiquette={t("briko")} />
        <p aria-live="polite" className={css.bulle} data-lire="">
          {cle === "consigne" ? t(`jeux.${partie.id}.consigne`) : t(`guide.${cle}`, valeurs)}
        </p>
      </div>
      <Contenu className={css.plateau}>
        {partie.finie ? (
          <div className={css.fin}>
            <MaisonAgrandie etiquette={t("maisonAgrandie")} />
            <SousTitre className={css.finTitre}>{t("gain", morceaux)}</SousTitre>
            <Texte taille={18}>{t("bilan", morceaux)}</Texte>
            <div className={css.finActions}>
              <button type="button" onClick={() => setPartie(commencer(partie.id))} className={css.rejouer}>
                {t("rejouer")}
              </button>
              <button type="button" onClick={() => setPartie(null)} className={css.autreIle}>
                {t("autreIle")}
              </button>
            </div>
          </div>
        ) : (
          <Fragment key={partie.id}>
            <Plateau partie={partie} changer={changer} SousTitre={SousTitre} />
          </Fragment>
        )}
      </Contenu>
    </div>
  );
}

function Mission({ classe, texte, children }: { classe: string; texte: string; children: ReactNode }) {
  const t = useTranslations("jeux.Monde");
  return (
    <div className={css.mission}>
      <p className={css.missionTexte} data-lire="">
        <strong className={css.missionTitre}>{t("mission", { classe })}</strong>
        <br />
        {texte}
      </p>
      {children}
    </div>
  );
}
