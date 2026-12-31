import type { Message, Retour } from "./moteur";

// Ce que le serveur dit d'une partie. Le navigateur l'affiche et n'y change rien.

/** Où l'élève joue : le jeu d'Architect de cette île, un jeu précis, ou un devoir. */
export type Lieu = { modele: string } & ({ defi: string; jeu?: undefined } | { jeu: string; defi?: undefined } | { defi?: undefined; jeu?: undefined });

export interface EtatPartie {
  etat: "en_cours" | "finie";
  partie: string;
  modele: string;
  /** Gestes déjà comptés : le numéro du prochain. */
  seq: number;
  points: number;
  vue: unknown;
  /** Réponse au dernier geste. `null` à l'ouverture, ou quand ce geste était déjà compté. */
  retour: Retour | null;
  /** Ce que dit le guide quand il n'y a pas de réponse à commenter. `null` : la consigne du jeu. */
  accueil: Message | null;
  /** `libre` : hors tournoi. La phrase « À retenir » de la maquette peut alors s'afficher quand le contenu n'en a pas. */
  fin: { max: number; briques: number; retenir: string | null; libre?: true } | null;
}
/** Pourquoi une partie ne s'ouvre pas. `absent` : jeu inconnu, retiré, pas relu, ou donné à quelqu'un d'autre. */
export type Refus = { etat: "absent" | "ferme" | "epuise" };
/** Un geste refusé sans rien perdre. `trop_vite` et `attends` : à refaire après ce délai, en millisecondes. */
export type GesteRefuse = { etat: "trop_vite" | "attends"; attendre: number } | { etat: "impossible" };

/** L'écran d'accueil d'un jeu. */
export interface DonneesIntro {
  modele: string;
  titre: string;
  /** Un jeu d'Architect garde les phrases des maquettes. Celui d'un enseignant en reçoit de plus générales. */
  architect: boolean;
  matiere: string;
  minutes: number | null;
  enCours: boolean;
  /** Devoir seulement. `reste` : essais, ou `null` sans limite. */
  defi: { reste: number | null } | null;
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Ce que demande une adresse. `null` : elle est mal formée. */
export function lieuDe(modele: string, { defi, jeu }: Record<string, string | undefined>): Lieu | null {
  if ((defi && jeu) || [defi, jeu].some((x) => x !== undefined && !UUID.test(x))) return null;
  return defi ? { modele, defi } : jeu ? { modele, jeu } : { modele };
}
