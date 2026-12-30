import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { t, type Tx } from "@/server/db";
import { adressePage, ecrire } from "./courriels";
import type { Adulte } from "./identite";
import type { Visite } from "./visite";

/** Un abonnement en cours change le texte d'EtatSuppr. */
export async function abonnementActif(tx: Tx, a: Adulte): Promise<boolean> {
  const l = await tx.select({ id: t.subscriptions.id }).from(t.subscriptions).innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.subscriptions.customerId)).where(and(eq(t.billingCustomers.userId, a.userId), inArray(t.subscriptions.status, ["actif", "echec"]))).limit(1);
  return l.length > 0;
}

/**
 * Ferme le compte : toutes les sessions tombent tout de suite, l'effacement suit en 30 jours au plus.
 * `null` : un membre de l'équipe doit d'abord perdre ses droits.
 */
export async function fermerCompte(tx: Tx): Promise<Date | null> {
  const r = await tx.execute<{ fin: string | Date | null }>(sql`select app.fermer_mon_compte() as fin`);
  const fin = r.rows[0]?.fin;
  return fin ? new Date(fin) : null;
}

export const dateLongue = (d: Date) => new Intl.DateTimeFormat("fr-CA", { dateStyle: "long", timeZone: "America/Toronto" }).format(d);

export async function apresFermeture(v: Visite, a: Adulte, fin: Date): Promise<void> {
  await ecrire("compteSupprime", a.courriel, { date: dateLongue(fin), adresse: adressePage("/contact") }, `ferme-${a.userId}`);
}
