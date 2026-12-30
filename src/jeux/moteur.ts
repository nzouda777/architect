import type { ZodType } from "zod";
import type textes from "@/messages/fr-CA/jeux.json";

// Le moteur de parties. Ce fichier ne contient que des types et du calcul pur : ni base, ni écran, ni horloge.
//
// COMMENT AJOUTER UN JEU, sans toucher au moteur :
//   1. `src/jeux/contenu/schemas.ts` : le schéma Zod de son contenu, tel qu'il est dans `game_versions` et `game_items`.
//   2. `src/jeux/<modele>/regles.ts` : un objet `Regles`. Tout y est pur. `vue` ne donne jamais une réponse pas encore trouvée.
//   3. `src/jeux/regles.ts` : une ligne dans `REGLES`. Le serveur sait alors ouvrir, corriger, reprendre et finir ce jeu.
//   4. `src/jeux/<modele>/Plateau.tsx` : ce que l'élève touche. Il reçoit `vue` et envoie des gestes. Il ne corrige rien.
//   5. `src/jeux/plateaux.ts` : une ligne `import()`. Le jeu n'est téléchargé que si on l'ouvre.
//   6. `src/jeux/habillage.tsx` : ses couleurs, son décor, sa vignette. `src/messages/fr-CA/jeux.json` : `Partie.jeux.<modele>`
//      et ses phrases du guide sous `Monde.guide`.
//   7. Une fiche dans `tests/unit/jeux.test.ts` (`JOUEURS`) : tout juste, tout faux et reprise se jouent alors tout seuls.
//
// L'ÉTAT N'EST ENREGISTRÉ NULLE PART : c'est la suite des gestes (`attempt_events`), rejouée depuis le début. Une partie reprise
// demain, sur un autre appareil, retombe donc exactement au même endroit, et un score se vérifie en rejouant ses gestes.

export type CleGuide = keyof (typeof textes)["Monde"]["guide"];
export interface Message {
  cle: CleGuide;
  valeurs?: Record<string, string | number>;
}

export const dire = (cle: CleGuide, valeurs?: Record<string, string | number>): Message => (valeurs ? { cle, valeurs } : { cle });

/** Une ligne de `game_items`. */
export interface LigneSource {
  id: string;
  prompt: string;
  answer: string;
  choices?: string[];
  explanation?: string;
}
export interface Source {
  contenu: unknown;
  lignes: LigneSource[];
  /** Seulement pour un jeu qui la demande (`Regles.memoire`), et jamais dans un devoir. */
  memoire?: Souvenir[];
}
/** La dernière réponse de cet élève sur une ligne, dans une partie d'avant. `jours` : jours passés jusqu'au début de la partie. */
export interface Souvenir {
  ligne: string;
  geste: unknown;
  jours: number;
}

/** Ce que le geste laisse dans `attempt_events`. */
export interface Trace {
  /** `reponse` : compte dans la réussite. `bonus` : des points, hors réussite. `aide` : un geste sans correction (carte retournée, lettre touchée). */
  genre: "reponse" | "indice" | "bonus" | "aide";
  /** `game_items.id`. */
  ligne: string | null;
  juste: boolean | null;
  /** Premier essai sur cette ligne. */
  premier: boolean;
  points: 0 | 5 | 10;
}
/** Une ligne de plus pour un geste qui répond à plusieurs questions d'un coup. `reponse` : ce que l'élève a répondu, en mots pour l'enseignant. */
export interface TraceLiee extends Trace {
  reponse: string;
}
export interface Retour {
  message: Message;
  ton: "juste" | "faux" | "neutre";
  /** Peut dire la réponse : le moteur la retire en tournoi. */
  explication?: string;
}
export interface Coup<E> {
  etat: E;
  trace: Trace;
  /** Le train de la Gare du temps corrige cinq wagons en un geste, l'accusation du Musée quatre indices. */
  autres?: TraceLiee[];
  retour: Retour;
}

/** J : contenu prêt à jouer. E : état. G : geste. V : ce que voit l'élève. Méthodes et non propriétés : un registre peut les ranger ensemble. */
export interface Regles<J = unknown, E = unknown, G = unknown, V = unknown> {
  modele: string;
  /** Contenu validé et mélangé. `graine` est propre à la partie : le même mélange à chaque reprise. `null` : contenu injouable. */
  lire(source: Source, graine: string): J | null;
  /** Strict : tout champ de trop (points, juste…) fait refuser le geste. */
  geste: ZodType<G>;
  debut(j: J): E;
  /** `null` : ce geste n'a pas de sens ici. Rien n'est enregistré. */
  jouer(j: J, e: E, g: G): Coup<E> | null;
  finie(j: J, e: E): boolean;
  vue(j: J, e: E): V;
  /** Le plus de points possible. */
  max(j: J): number;
  /** Nombre de questions : le dénominateur de la réussite. */
  questions(j: J): number;
  /** « À retenir », à la fin. */
  retenir?(j: J, e: E): string | null;
  /** Message quand on ouvre ou reprend la partie. Sans lui : la consigne. */
  accueil?(j: J, e: E): Message | null;
  /** Ce jeu choisit son contenu d'après les parties d'avant (cartes mémoire). */
  memoire?: true;
  /** Temps minimal entre deux gestes, en millisecondes. Sous ce temps, ce n'est pas une main. */
  delai: number;
  /** Temps moyen par réponse, en millisecondes, sous lequel une partie très réussie attend le regard d'une personne. */
  humain: number;
}

/** 10 points au premier essai, 5 après une erreur ou un indice. */
export const pointsDe = (premier: boolean): 5 | 10 => (premier ? 10 : 5);
/** Cinq points font une brique. */
export const briquesDe = (points: number) => Math.floor(points / 5);

export interface Rejeu<E> {
  etat: E;
  points: number;
  justes: number;
  /** Lignes écrites dans `attempt_events` : une par geste, plus ses traces liées. C'est le numéro du prochain geste. */
  gestes: number;
}
export const depart = <J, E, G, V>(r: Regles<J, E, G, V>, j: J): Rejeu<E> => ({ etat: r.debut(j), points: 0, justes: 0, gestes: 0 });

export function avancer<J, E, G, V>(r: Regles<J, E, G, V>, j: J, p: Rejeu<E>, geste: unknown): { partie: Rejeu<E>; coup: Coup<E> } | null {
  const g = r.geste.safeParse(geste);
  if (!g.success || r.finie(j, p.etat)) return null;
  const coup = r.jouer(j, p.etat, g.data);
  if (!coup) return null;
  const traces: Trace[] = [coup.trace, ...(coup.autres ?? [])];
  const points = traces.reduce((n, t) => n + t.points, p.points);
  const justes = traces.filter((t) => t.genre === "reponse" && t.premier && t.juste).length;
  return { coup, partie: { etat: coup.etat, points: Math.min(r.max(j), points), justes: p.justes + justes, gestes: p.gestes + traces.length } };
}

/** Une ligne de `attempt_events` qui n'est pas un geste : la suite de celui d'avant. Aucun jeu n'accepte un geste de cette forme. */
export const estSuite = (geste: unknown): boolean => typeof geste === "object" && geste !== null && "suite" in geste;

/** Rejoue des gestes enregistrés. Un geste devenu impossible arrête tout : le contenu ne correspond plus à la partie. */
export function rejouer<J, E, G, V>(r: Regles<J, E, G, V>, j: J, gestes: readonly unknown[]): Rejeu<E> | null {
  let p = depart(r, j);
  for (const g of gestes) {
    const suite = avancer(r, j, p, g);
    if (!suite) return null;
    p = suite.partie;
  }
  return p;
}

/** Une partie presque sans faute, trop vite pour un humain. Elle n'est pas annulée : une personne la regarde. */
export const suspecte = (r: Pick<Regles, "humain">, p: { reponses: number; justes: number; questions: number; duree: number }) => p.reponses >= 3 && p.justes * 10 >= p.questions * 8 && p.duree < p.reponses * r.humain;
