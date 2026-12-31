import "server-only";
import { z } from "zod";
import { FICHIER_COURS_MAX } from "@/ecrans/ia/contrats";
import { lireCours } from "./extraction";

// Un Word, un PowerPoint ou un PDF devient du texte, montré à la personne avant tout dépôt. Le fichier n'est écrit nulle part.

/** Le fichier voyage en base64, un tiers plus long. */
export const TAILLE_ENVOI = Math.ceil((FICHIER_COURS_MAX * 4) / 3) + 2_000;
export const ENTREE_FICHIER = z.object({ contenu: z.base64().min(4) });
export const lireEnvoi = async (contenu: string) => {
  const r = await lireCours(Buffer.from(contenu, "base64"));
  return r.ok ? { etat: "lu" as const, texte: r.texte, coupe: r.coupe } : { etat: "refus" as const, raison: r.raison };
};
