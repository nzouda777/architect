// Outils des données livrées avec le projet : le socle (`socle/`) et la démonstration (`demo/`).
import { createHash } from "node:crypto";
import { getTableColumns, type InferInsertModel } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgTable } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

export type BaseSemis = Pick<NodePgDatabase<typeof schema>, "insert" | "select" | "update" | "execute">;

/** Identifiant stable tiré d'un nom : relancer retrouve les mêmes lignes. Forme UUID v7. */
export function idStable(famille: "architect-demo" | "architect-socle", nom: string): string {
  const h = createHash("sha256").update(`${famille}:${nom}`).digest("hex");
  const variante = ((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16);
  return `019b0000-${h.slice(8, 12)}-7${h.slice(13, 16)}-${variante}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}

/** Ajoute ce qui manque, ne touche pas à ce qui existe. */
export async function ajouter<T extends PgTable>(db: BaseSemis, table: T, lignes: InferInsertModel<T>[]): Promise<void> {
  const parLot = Math.floor(60_000 / Object.keys(getTableColumns(table)).length);
  for (let i = 0; i < lignes.length; i += parLot) await db.insert(table).values(lignes.slice(i, i + parLot)).onConflictDoNothing();
}
