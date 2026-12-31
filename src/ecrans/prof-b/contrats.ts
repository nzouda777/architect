import type { ModeleStudio } from "@/jeux/contenu/modeles";

// Formes de données partagées par l'écran et le serveur. Aucun accès au serveur.

export const MODELES = ["mots", "quiz", "paires", "tri", "phrase", "bingo", "lettres", "cartes", "trous", "frise", "carte", "enquete", "calcul"] as const;
export type Modele = (typeof MODELES)[number] | ModeleStudio;

export const MATIERES = ["francais", "mathematique", "sciences", "univers_social", "anglais", "logique"] as const;
export type Matiere = (typeof MATIERES)[number];

export const FORMATS = ["docx", "pptx", "pdf", "google_docs", "canva"] as const;
export type Format = (typeof FORMATS)[number];

/** Un jeu mis sur papier. Le même objet sert à l'aperçu, à l'impression et à la fabrication d'un fichier. */
export type FicheVue = {
  titre: string;
  modele: Modele;
  lignes: { question: string; reponse: string; choix?: readonly string[]; explication?: string }[];
  /** Mots cachés. */
  grille?: { grille: string; colonnes: number };
  /** Bingo : seize cases. */
  cases?: readonly string[];
  /** Tri : les catégories. */
  categories?: readonly string[];
  /** Enquête : les personnes. `numero` vide : les indices n'en parlent pas. */
  suspects?: readonly { nom: string; numero: number | null }[];
};
export type OptionsFiche = { corrige: boolean; gros: boolean; niveaux: boolean };

/** Exports du mois : `max` vide, sans limite. */
export type Quota = { max: number | null; reste: number; repart: string };

export const GENRES_PLAN = ["lecon", "defi", "tableau", "hors", "groupe", "rendre"] as const;
export type GenrePlan = (typeof GENRES_PLAN)[number];
