import "server-only";
import { eq, sql } from "drizzle-orm";
import { t, type Tx } from "@/server/db";

export type EtatSuspension = "fait" | "deja" | "equipe" | "ferme" | "refuse";

/**
 * Suspend ou rétablit un compte. La base décide (`app.changer_suspension`) : administration seulement, jamais soi-même,
 * jamais un membre de l'équipe avant le retrait de son rôle. Ses sessions et son appareil familial se ferment dans la même transaction.
 */
export async function changerSuspension(tx: Tx, compte: string, suspendre: boolean): Promise<EtatSuspension> {
  const r = await tx.execute<{ etat: EtatSuspension }>(sql`select app.changer_suspension(${compte}::uuid, ${suspendre}) as etat`);
  return r.rows[0]?.etat ?? "refuse";
}
export const autreCompte = async (tx: Tx, id: string, qui: { userId: string }): Promise<boolean> => id !== qui.userId && (await tx.select({ id: t.users.id }).from(t.users).where(eq(t.users.id, id))).length > 0;
