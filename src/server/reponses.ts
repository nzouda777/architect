import "server-only";
import { sql } from "drizzle-orm";
import { estLieu, LIEUX } from "@/jeux/carte/lieux";
import { messages } from "@/messages";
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
  const { mots, ...g } = geste as Record<string, unknown>;
  // `suite` : une ligne écrite par un geste qui corrige plusieurs questions, déjà en mots.
  for (const cle of ["choix", "etal", "mot", "suite", "coche", "accuser"]) if (typeof g[cle] === "string") return g[cle];
  const { cartes, bingo } = messages.jeux.Plateaux;
  if (estLieu(g.lieu)) return LIEUX[g.lieu].nom;
  if (g.note === "oublie" || g.note === "hesite" || g.note === "trouve") return cartes[g.note];
  if (g.absente === true) return bingo.absent;
  return Array.isArray(mots) ? mots.filter((m) => typeof m === "string").join(" ") : "";
}
