import "server-only";
import { z } from "zod";
import { modeLocal } from "@/server/securite/env";

// Le fournisseur, le modèle, la clé et les prix viennent des variables du serveur. Un message nomme la variable, jamais sa valeur.
// Rien n'est supposé : une clé sans modèle ou sans prix laisse l'IA fermée, parce que le budget ne pourrait pas être compté.

export const FOURNISSEURS = ["anthropic", "openai", "google"] as const;
type Env = Readonly<Record<string, string | undefined>>;
const prix = z.coerce.number().min(0).max(100_000);
const schema = z.object({
  AI_PROVIDER: z.enum(FOURNISSEURS),
  AI_MODEL: z.string().trim().min(2).max(120).regex(/^[\w.:/@-]+$/),
  AI_API_KEY: z.string().trim().min(16),
  /** Cents pour un million de jetons. */
  AI_PRIX_ENTREE: prix,
  AI_PRIX_SORTIE: prix.refine((n) => n > 0),
});
export interface ReglagesIA {
  fournisseur: (typeof FOURNISSEURS)[number] | "essai";
  modele: string;
  cle: string;
  /** Millièmes de cent par million de jetons : le même nombre que des cents par millier de jetons, en entiers. */
  prixEntree: number;
  prixSortie: number;
}
export type LectureIA = { etat: "pret"; reglages: ReglagesIA } | { etat: "essai"; reglages: ReglagesIA } | { etat: "ferme"; manque: string[] };

/** Prix inventés du faux modèle : ils font marcher le budget pendant les essais. Ce ne sont les prix de personne. */
const ESSAI: ReglagesIA = { fournisseur: "essai", modele: "faux-modele-local", cle: "", prixEntree: 300, prixSortie: 1500 };

/** Sans clé : le faux modèle sur un ordinateur de développement, l'IA fermée partout ailleurs. */
export function lireReglagesIA(env: Env = process.env): LectureIA {
  if (!env.AI_API_KEY) return modeLocal(env) ? { etat: "essai", reglages: ESSAI } : { etat: "ferme", manque: ["AI_API_KEY"] };
  const lu = schema.safeParse(env);
  if (!lu.success) return { etat: "ferme", manque: [...new Set(lu.error.issues.map((i) => String(i.path[0])))] };
  const e = lu.data;
  return { etat: "pret", reglages: { fournisseur: e.AI_PROVIDER, modele: e.AI_MODEL, cle: e.AI_API_KEY, prixEntree: e.AI_PRIX_ENTREE, prixSortie: e.AI_PRIX_SORTIE } };
}
/** Coût en millièmes de cent, arrondi vers le haut. */
export const coutDe = (r: Pick<ReglagesIA, "prixEntree" | "prixSortie">, entree: number, sortie: number): number => Math.ceil((entree * r.prixEntree + sortie * r.prixSortie) / 1000);
