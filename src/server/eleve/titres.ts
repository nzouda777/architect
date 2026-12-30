import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "@/server/db";

/**
 * Titres des jeux que cet élève a joués, même un jeu privé de son enseignante ou retiré depuis. Le titre, jamais le contenu ni l'auteur.
 * À appeler avec `avecEleve`, ou avec l'identité d'un de ses parents : pour toute autre personne, la base ne rend rien.
 */
export async function titresJoues(tx: Tx, eleveId: string): Promise<Map<string, string>> {
  const r = await tx.execute<{ jeu: string; titre: string }>(sql`select jeu, titre from app.titres_joues(${eleveId}::uuid)`);
  return new Map(r.rows.map((x) => [x.jeu, x.titre]));
}
