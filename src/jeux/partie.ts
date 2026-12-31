import type { Coequipier } from "./equipe";
import type { Message, Retour } from "./moteur";

// Ce que le serveur dit d'une partie. Le navigateur l'affiche et n'y change rien.

/** Où l'élève joue : le jeu d'Architect de cette île, ou un seul de ces endroits. `finale` va avec `tournoi`. */
export interface Lieu {
  modele: string;
  defi?: string;
  jeu?: string;
  equipe?: string;
  tournoi?: string;
  finale?: true;
}
const ENDROITS = ["defi", "jeu", "equipe", "tournoi"] as const;
export const lieuClair = (l: Partial<Record<(typeof ENDROITS)[number] | "finale", unknown>>): boolean => ENDROITS.filter((k) => l[k]).length <= 1 && (!l.finale || Boolean(l.tournoi));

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
  /** En équipe : qui porte quel indice, et qui est là. */
  equipe?: { id: string; membres: Coequipier[] };
  /** Finale : millisecondes avant que le serveur ferme la partie. Rien ne défile à l'écran. */
  ferme?: number;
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
  /** Mon équipe pour ce jeu, formée par l'enseignant. `null` : pas d'équipe. Absent : ce jeu se joue seul. */
  equipe?: string | null;
  /** On y vient d'une équipe ou d'un tournoi : la façon de jouer est déjà choisie. */
  choisi?: "equipe" | "tournoi" | "finale" | "hors";
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Ce que demande une adresse. `null` : elle est mal formée. */
export function lieuDe(modele: string, r: Record<string, string | undefined>): Lieu | null {
  const l: Lieu = { modele };
  for (const k of ENDROITS) {
    const v = r[k];
    if (v === undefined) continue;
    if (!UUID.test(v)) return null;
    l[k] = v;
  }
  if (r.finale) l.finale = true;
  return lieuClair(l) ? l : null;
}
