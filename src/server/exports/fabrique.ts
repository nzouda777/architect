import "server-only";
import type { FicheVue } from "@/ecrans/prof-b/contrats";
import type { Fabrique } from "./contrat";
import { docx } from "./docx";
import { pdf } from "./pdf";
import { pptx } from "./pptx";

/**
 * Pour offrir un format, il suffit de l'ajouter à `FABRIQUES` : l'écran, le quota, le téléchargement et les textes suivent.
 * Google Docs et Canva n'y sont pas : ils envoient vers un compte relié au lieu de rendre un fichier, et leurs drapeaux sont éteints.
 */
export type FormatFichier = "docx" | "pptx" | "pdf";
export type Fabriques = Partial<Record<FormatFichier, Fabrique>>;

export const FABRIQUES: Fabriques = { docx, pptx, pdf };

export const TYPES_FICHIER: Record<FormatFichier, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  pdf: "application/pdf",
};
export const estFichier = (f: string): f is FormatFichier => f in TYPES_FICHIER;

const DEBUTS: Record<FormatFichier, string> = { docx: "PK", pptx: "PK", pdf: "%PDF-" };
/** La sonde du service : une fiche inventée dans chaque format. Lève une erreur si un fichier manque ou n'a pas la bonne forme. */
export async function essayerExports(fabriques: Fabriques = FABRIQUES): Promise<void> {
  const fiche: FicheVue = { modele: "quiz", titre: "Essai du service", lignes: [{ question: "Combien font 2 + 2 ?", reponse: "4", choix: ["3", "4", "5"] }] };
  for (const f of Object.keys(DEBUTS) as FormatFichier[]) {
    const fait = await fabriques[f]?.(fiche, { corrige: true, gros: false, niveaux: true });
    if (!fait || fait.pages < 1 || !Buffer.from(fait.contenu.subarray(0, 5)).toString("latin1").startsWith(DEBUTS[f])) throw new Error(`Export ${f} impossible`);
  }
}
