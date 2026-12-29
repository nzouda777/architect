"use client";

import { useTranslations } from "next-intl";
import { Fragment, useState } from "react";
import { route } from "@/routes";
import { Aller, BoutonsEleve, Briko, Icone, Texte } from "@/ui";
import { jeu, type IdJeu } from "./demonstration";
import { CielCarte, Collines, Ile, MaisonAgrandie, PortraitJoueur, Brique, SceneJeu } from "./dessins";
import { Plateau } from "./Plateau";
import { briquesGagnees, commencer, departDe, ILES_JOUABLES, pointsPossibles, type Depart, type Partie } from "./partie";
import css from "./Monde.module.css";

type Props = {
  joueur: { prenom: string; niveau: number; briques: number };
  mission: { classe: string; texte: string; jeu: IdJeu };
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

export function Monde({ joueur, mission, depart = "carte", integre }: Props) {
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
            <PortraitJoueur etiquette={t("avatar", { prenom: joueur.prenom })} />
            <div className={css.niveau}>
              <strong className={css.nomJoueur}>{t("niveau", { prenom: joueur.prenom, niveau: joueur.niveau })}</strong>
              <div className={css.jauge}>
                <div className={css.jaugePleine} style={{ width: `${Math.min(100, (briques - 200) / 2)}%` }} />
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
            <Titre className={css.titre}>{t("ouJouer")}</Titre>
            <Aller href={route("Arcade")} className={css.archipel}>
              {t("archipel")}
            </Aller>
          </div>
          <div className={css.iles}>
            {ILES_JOUABLES.map((id) => (
              <button key={id} type="button" onClick={() => setPartie(commencer(id))} className={css.ile}>
                <Ile nom={id} />
                <strong className={css.nomIle}>{t(`iles.${id}.nom`)}</strong>
                {t(`iles.${id}.detail`, { classe: mission.classe })}
              </button>
            ))}
            <button type="button" disabled className={css.ile}>
              <Ile nom="observatoire" />
              <strong className={css.nomIle}>{t("iles.observatoire.nom")}</strong>
              {t("iles.observatoire.detail")}
            </button>
          </div>
          <div className={css.mission}>
            <p className={css.missionTexte}>
              <strong className={css.missionTitre}>{t("mission", { classe: mission.classe })}</strong>
              <br />
              {mission.texte}
            </p>
            <button type="button" onClick={() => setPartie(commencer(mission.jeu))} className={css.partir}>
              {t("partir")}
            </button>
          </div>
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
        <p aria-live="polite" className={css.bulle}>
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
