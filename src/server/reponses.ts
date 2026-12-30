import "server-only";
import { sql } from "drizzle-orm";
import { t } from "@/server/db";

/**
 * `game_items.answer` telle qu'elle est écrite. À prendre à la place de la colonne dans tout `select` :
 * Drizzle relit une deuxième fois un texte déjà lu, et la réponse « 10 » devient un nombre, « true » un booléen.
 */
export const reponseLue = sql<unknown>`${t.gameItems.answer}`;

/** Le geste d'un élève, en mots pour l'enseignant. Un numéro de carte ou de case ne lui dirait rien : il est ignoré. */
export function gesteEnTexte(geste: unknown): string {
  if (typeof geste === "string") return geste;
  if (typeof geste === "number") return String(geste);
  if (!geste || typeof geste !== "object") return "";
  const [choix, etal, mots] = ["choix", "etal", "mots"].map((cle) => (geste as Record<string, unknown>)[cle]);
  if (typeof choix === "string") return choix;
  if (typeof etal === "string") return etal;
  return Array.isArray(mots) ? mots.filter((m) => typeof m === "string").join(" ") : "";
}
