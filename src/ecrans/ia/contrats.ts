// Ce que le moteur IA et ses écrans se disent. Aucun accès au serveur ni à Zod : l'écran et le serveur s'en servent.

/** Les douze types de jeux proposés à l'IA, dans l'ordre des maquettes. La tour de calcul se remplit sans IA. */
export const TYPES = ["mots", "quiz", "paires", "tri", "phrase", "lettres", "bingo", "cartes", "trous", "frise", "carte", "enquete"] as const;
export type TypeJeu = (typeof TYPES)[number];
export const estType = (s: unknown): s is TypeJeu => (TYPES as readonly unknown[]).includes(s);

/** `a` : ce que la personne corrige. `b` : la réponse, l'indice, l'étal ou la date qui va avec. Même forme pour les douze jeux. */
export const BORNES_IA: Record<TypeJeu, { min: number; max: number; base: number }> = {
  mots: { min: 4, max: 8, base: 5 },
  quiz: { min: 3, max: 10, base: 4 },
  paires: { min: 4, max: 8, base: 5 },
  tri: { min: 5, max: 12, base: 6 },
  phrase: { min: 3, max: 5, base: 3 },
  lettres: { min: 4, max: 6, base: 5 },
  bingo: { min: 4, max: 16, base: 6 },
  cartes: { min: 4, max: 20, base: 6 },
  trous: { min: 3, max: 8, base: 4 },
  frise: { min: 4, max: 6, base: 4 },
  carte: { min: 4, max: 8, base: 4 },
  enquete: { min: 3, max: 4, base: 3 },
};
export const TEXTE_LIGNE_MAX = 160;
export const COURS_MAX = 40_000;
export const TITRE_COURS_MAX = 160;
export const FICHIER_COURS_MAX = 20 * 1024 * 1024;

/** Pourquoi une ligne demande plus d'attention. Un doute est montré, jamais caché. */
export const DOUTES = ["horsCours", "calcul", "choixProche", "deduction", "liberte", "corrigee"] as const;
export type Doute = (typeof DOUTES)[number];
/** Pourquoi le code refuse une ligne. */
export const REFUS = ["source", "vide", "reponse", "choix", "calcul", "mot", "motAbsent", "long", "interdit", "nom", "double", "indiceDouble", "devoile", "categorie", "date", "lieu", "trou", "phrase", "solution"] as const;
export type Refus = (typeof REFUS)[number];

export interface LigneVue {
  id: string;
  a: string;
  b: string;
  choix?: string[];
  explication?: string;
  /** Rang de la phrase source, à partir de 1, et sa copie mot pour mot. */
  phrase: number;
  source: string;
  garde: boolean;
  validee: boolean;
  doute: Doute | null;
}
export type Adaptation = 0 | 1 | 2;
export type EtatType = "a_preparer" | "en_cours" | "pret" | "valide" | "echec";
export interface TypeVue {
  type: TypeJeu;
  fit: Adaptation;
  /** Écrite par l'analyse ; vide : la phrase de l'écran. */
  raison: string;
  etat: EtatType;
  tache: string | null;
  jeu: string | null;
  lignes: LigneVue[];
  reserve: number;
  refusees: number;
  etals: string[];
  erreur: string | null;
}
export interface NotionVue {
  id: string;
  titre: string;
  source: string;
  garde: boolean;
}
export type EtatCours = "analyse" | "pret" | "echec";
export interface CoursVue {
  id: string;
  titre: string;
  matiere: string;
  annee: number | null;
  /** Qui l'a déposé, quand ce n'est pas la personne qui regarde ou quand l'équipe regarde. */
  par: string | null;
  /** `false` : l'équipe lit le cours d'un enseignant sans pouvoir y toucher. */
  modifiable: boolean;
  phrases: string[];
  /** Rangs des phrases laissées de côté : elles ressemblent à une consigne donnée à l'IA. */
  ecartees: number[];
  horsSujet: boolean;
  etat: EtatCours;
  erreur: string | null;
  notions: NotionVue[];
  types: TypeVue[];
  /** Classe à qui un jeu de ce cours a déjà été donné. */
  donne: string | null;
  envoye: boolean;
}
export interface CarteCours {
  id: string;
  titre: string;
  matiere: string;
  annee: number | null;
  par: string | null;
  valides: number;
  donne: string | null;
  envoye: boolean;
}
/** Fermée : pourquoi, sans détail technique. `essai` : le faux modèle local propose, et l'écran le dit. */
export type EtatIA = { ouverte: true; essai: boolean } | { ouverte: false; raison: "cle" | "arret" | "budget" };
export interface QuotaVue {
  max: number;
  utilises: number;
  repart: string;
  gratuit: boolean;
}
export interface ClasseVue {
  id: string;
  nom: string;
  annee: number | null;
}
/** Où un nom ou une adresse a été trouvé. Reste à l'écran : jamais dans un journal. */
export interface NomTrouve {
  phrase: number;
  extrait: string;
  mot: string;
  genre: "eleve" | "forme" | "courriel" | "telephone";
}
