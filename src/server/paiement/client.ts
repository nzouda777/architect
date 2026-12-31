import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Offre } from "@/ecrans/pay/prix";
import { avecSysteme, t } from "@/server/db";

type Client = typeof t.billingCustomers.$inferSelect;
export type Abonnement = typeof t.subscriptions.$inferSelect;

export const clientDe = async (userId: string): Promise<Client | null> => (await avecSysteme("client d'un compte", (tx) => tx.select().from(t.billingCustomers).where(eq(t.billingCustomers.userId, userId))))[0] ?? null;

/** L'abonnement en cours d'une personne à une offre, tel que Stripe l'a confirmé. */
export async function vivantDe(userId: string, offre: Offre): Promise<{ client: Client; abonnement: Abonnement } | null> {
  const [s, c] = [t.subscriptions, t.billingCustomers];
  const [l] = await avecSysteme("abonnement d'un compte", (tx) => tx.select({ client: c, abonnement: s }).from(s).innerJoin(c, eq(c.id, s.customerId)).where(and(eq(c.userId, userId), eq(s.plan, offre), inArray(s.status, ["actif", "echec"]))).limit(1));
  return l ?? null;
}
/** Un abonnement et un client que Stripe connaît. Les données de démonstration n'y sont pas. */
export type Relie = { client: Client & { stripeCustomerId: string }; abonnement: Abonnement & { stripeSubscriptionId: string } };
export async function relieDe(userId: string, offre: Offre): Promise<Relie | null> {
  const l = await vivantDe(userId, offre);
  return l?.client.stripeCustomerId && l.abonnement.stripeSubscriptionId ? (l as Relie) : null;
}

export const noterRaison = (abonnement: string, raison: Abonnement["cancelReason"]) =>
  avecSysteme("raison d'un arrêt", (tx) => tx.update(t.subscriptions).set({ cancelReason: raison, updatedAt: sql`now()` }).where(eq(t.subscriptions.id, abonnement)));
