import "server-only";
import type { FicheVue, OptionsFiche } from "@/ecrans/prof-b/contrats";

/**
 * Le contrat entre l'écran d'export et la fabrication des fichiers.
 *
 * Une fabrique reçoit la fiche déjà lue et contrôlée, et rend les octets du fichier. Elle n'ouvre ni base, ni réseau.
 * - `options.corrige` : le corrigé sur une page à part. `options.gros` : gros caractères. `options.niveaux` : une version simple en plus.
 * - `fiche` ne contient aucun renseignement sur un élève, ni le nom de l'auteur.
 * - Une erreur lancée annule tout : ni export enregistré, ni quota consommé.
 *
 * Pour offrir un format, il suffit de l'ajouter à `FABRIQUES` : l'écran, le quota, le téléchargement et les textes suivent.
 * Google Docs et Canva n'y sont pas : ils envoient vers un compte relié au lieu de rendre un fichier, et leurs drapeaux sont éteints.
 */
export type Fabrique = (fiche: FicheVue, options: OptionsFiche) => Promise<{ contenu: Uint8Array<ArrayBuffer>; pages: number }>;
export type FormatFichier = "docx" | "pptx" | "pdf";
export type Fabriques = Partial<Record<FormatFichier, Fabrique>>;

export const FABRIQUES: Fabriques = {};

export const TYPES_FICHIER: Record<FormatFichier, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  pdf: "application/pdf",
};
export const estFichier = (f: string): f is FormatFichier => f in TYPES_FICHIER;
