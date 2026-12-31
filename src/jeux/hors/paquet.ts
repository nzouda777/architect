import type { Reglages } from "@/ecrans/eleve/reglages";
import { debutFenetre, decider, instantLocal, momentLocal, type Limites } from "@/temps-de-jeu";
import type { Eleve } from "@/ui";
import type { Source } from "../moteur";

// Ce que l'appareil garde pour jouer sans réseau, et ce qu'il renvoie. Calcul pur : ni base, ni navigateur.

/** Un billet, et ce qu'il ouvre, se périment ensemble. */
export const JOURS_BILLET = 7;
const JOUR = 86_400_000;
/** Jamais hors ligne : ces cartes se choisissent d'après la mémoire que garde le serveur. */
export const SANS_BILLET: readonly string[] = ["cartes"];
/** Une pause ne compte pas comme du jeu au-delà de deux minutes, comme en ligne. */
const PAUSE_MAX = 120_000;

export interface JeuGarde {
  /** L'identifiant de la future partie, choisi par le serveur : une seule partie par billet. */
  partie: string;
  modele: string;
  titre: string;
  architect: boolean;
  matiere: string;
  minutes: number | null;
  defi: boolean;
  source: Source;
  billet: string;
  signature: string;
}
export interface Paquet {
  /** Repère opaque de l'élève : l'appareil sait que ce n'est plus la même personne, sans connaître personne. */
  cle: string;
  eleve: Eleve;
  reglages: Reglages;
  emis: number;
  /** Les limites du parent. `null` : aucune. `jouees` : minutes déjà comptées par le serveur. */
  temps: { limites: Limites; jouees: number } | null;
  jeux: JeuGarde[];
}
/** Un geste et le moment où il a été fait, en millisecondes depuis le début de la partie. */
export interface GesteDate {
  g: unknown;
  t: number;
}
export interface PartieGardee {
  partie: string;
  cle: string;
  defi: boolean;
  billet: string;
  signature: string;
  debut: number;
  gestes: GesteDate[];
  finie: boolean;
}

export const perime = (emis: number, ici: number) => ici - emis > JOURS_BILLET * JOUR;

/** Durée de jeu en millisecondes, pauses coupées. */
export const dureeDe = (gestes: readonly GesteDate[]) => gestes.reduce((n, x, i) => n + Math.min(PAUSE_MAX, Math.max(0, x.t - (gestes[i - 1]?.t ?? 0))), 0);

/** Le temps de jeu, sans le serveur : les mêmes règles, avec ce qui a été joué depuis le paquet. Un devoir n'est jamais bloqué. */
export function peutJouerHors(p: Paquet, parties: readonly PartieGardee[], defi: boolean, ici: Date): boolean {
  if (defi || !p.temps) return true;
  const fenetre = debutFenetre(momentLocal(ici));
  const depuis = instantLocal(fenetre, 0).getTime();
  const avant = debutFenetre(momentLocal(new Date(p.emis))) === fenetre ? p.temps.jouees : 0;
  const ici2 = parties.filter((x) => !x.defi && x.debut >= depuis).reduce((n, x) => n + dureeDe(x.gestes), 0) / 60_000;
  return decider(p.temps.limites, avant + ici2, ici).peut;
}
