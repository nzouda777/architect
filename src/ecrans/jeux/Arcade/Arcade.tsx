import { useTranslations } from "next-intl";
import type { ComponentType } from "react";
import { route } from "@/routes";
import { Aller } from "@/ui";
import { CielArcade, IleBingo, IleCarte, IleCartes, IleEnquete, IleFrise, IleLettres, IlePremier, IleTrous } from "../Jeu/dessins";
import { Brique } from "../Monde/dessins";
import css from "./Arcade.module.css";

const ILES = [
  { modele: "lettres", ecran: "JeuLettres", Dessin: IleLettres },
  { modele: "bingo", ecran: "JeuBingo", Dessin: IleBingo },
  { modele: "cartes", ecran: "JeuCartes", Dessin: IleCartes },
  { modele: "trous", ecran: "JeuTrous", Dessin: IleTrous },
  { modele: "frise", ecran: "JeuFrise", Dessin: IleFrise },
  { modele: "carte", ecran: "JeuGeo", Dessin: IleCarte },
  { modele: "enquete", ecran: "JeuEnquete", Dessin: IleEnquete },
] as const satisfies readonly { modele: string; ecran: Parameters<typeof route>[0]; Dessin: ComponentType }[];
export const MODELES_ARCADE = ILES.map((i) => i.modele);

export interface PropsArcade {
  briques: number;
  /** Pour un vrai élève. `fermees` : modèles retirés par l'équipe. `equipe` : l'équipe formée par l'enseignant, s'il y en a une. Sans elle, la mission se mène seul. */
  reel?: { fermees: readonly string[]; equipe: string | null };
}

export function Arcade({ briques, reel }: PropsArcade) {
  const t = useTranslations("jeux.Arcade");
  const ouverte = (modele: string) => !reel?.fermees.includes(modele);
  return (
    <div className={css.archipel}>
      <CielArcade />
      <main className={css.contenu}>
        <div className={css.haut}>
          <h1 className={css.titre} data-lire="">
            {t("titre")}
          </h1>
          <div className={css.briques}>
            <Brique />
            {t("briques", { nombre: briques })}
          </div>
        </div>
        <div className={css.iles}>
          {ILES.filter((i) => ouverte(i.modele)).map(({ modele, ecran, Dessin }) => (
            <Aller key={modele} href={route(ecran)} className={css.ile}>
              <Dessin />
              <strong className={css.nom}>{t(`iles.${modele}.nom`)}</strong>
              {reel && modele === "enquete" ? t("iles.enquete.detailSeul") : t(`iles.${modele}.detail`)}
            </Aller>
          ))}
          <Aller href={route("Monde")} className={css.ile}>
            <IlePremier />
            <strong className={css.nom}>{t("premier")}</strong>
            {t("premierDetail")}
          </Aller>
        </div>
        {ouverte("enquete") ? (
          <div className={css.mission}>
            <p className={css.missionTexte} data-lire="">
              <strong className={css.missionTitre}>{t(reel && !reel.equipe ? "mission" : "missionEquipe")}</strong>
              <br />
              {t(!reel ? "missionEquipeTexte" : reel.equipe ? "missionEnsemble" : "missionTexte")}
            </p>
            <Aller href={reel?.equipe ? route("ElvEquipe", { id: reel.equipe }) : route("JeuEnquete")} className={css.partir}>
              {t(reel && !reel.equipe ? "enqueter" : "rejoindre")}
            </Aller>
          </div>
        ) : null}
      </main>
    </div>
  );
}
