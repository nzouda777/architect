import * as a from "@/server/actions/ia";
import type { GestesIA } from "./gestes";
import { route } from "@/routes";

export const GESTES_PROF: GestesIA = {
  deposer: a.deposerCours,
  reanalyser: a.reanalyserCours,
  suivre: a.suivreCours,
  effacer: a.effacerCours,
  preparer: a.preparerJeu,
  corriger: a.corrigerLignes,
  autre: a.autreLigne,
  valider: a.validerJeu,
  devalider: a.devaliderJeu,
  notions: a.garderNotions,
  fichier: `${route("CoursIA")}/fichier`,
};
export const GESTES_EQUIPE: GestesIA = {
  deposer: a.deposerCoursEquipe,
  reanalyser: a.reanalyserCoursEquipe,
  suivre: a.suivreCoursEquipe,
  effacer: a.effacerCoursEquipe,
  preparer: a.preparerJeuEquipe,
  corriger: a.corrigerLignesEquipe,
  autre: a.autreLigneEquipe,
  valider: a.validerJeuEquipe,
  devalider: a.devaliderJeuEquipe,
  envoyer: a.envoyerCoursEquipe,
  fichier: `${route("AdminIA")}/fichier`,
};
