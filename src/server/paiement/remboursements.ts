import "server-only";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import { noterRaison, relieDe } from "./client";
import { passerelleOuverte } from "./passerelle";
import { DETAIL_ECOLE, joindreReponse } from "./refus";
import { relire } from "./ecoles";
import { synchroniser } from "./synchroniser";

// Rendre de l'argent en deux temps : la base réserve le montant sous verrou, puis Stripe le rend.
// Entre les deux, une panne laisse une ligne « transmis » sans numéro de Stripe : la tâche la reprend, avec la même clé.

type Raison = (typeof t.refunds.$inferSelect)["reason"];
const r = t.refunds;

/** Ce qui peut encore être rendu sur une facture. */
export async function resteARendre(tx: Tx, facture: string): Promise<number> {
  const [f] = await tx.select({ total: t.invoices.totalCents, etat: t.invoices.status }).from(t.invoices).where(eq(t.invoices.id, facture));
  if (f?.etat !== "payee") return 0;
  const [x] = await tx.select({ n: sql<number>`coalesce(sum(${r.amountCents}), 0)::int` }).from(r).where(and(eq(r.invoiceId, facture), inArray(r.status, ["transmis", "rembourse"])));
  return f.total - (x?.n ?? 0);
}

export type Reservation = { etat: "transmis"; id: string } | { etat: "trop"; reste: number } | { etat: "hors_stripe" };
/** Sous l'identité de l'équipe. Le verrou sur la facture fait attendre un second clic, qui voit alors ce qui reste. */
export async function reserver(tx: Tx, qui: { userId: string }, d: { facture: string; cents: number; raison: Raison; motif: string; vu?: number }): Promise<Reservation> {
  const [f] = await tx.select({ stripe: t.invoices.stripeInvoiceId }).from(t.invoices).where(eq(t.invoices.id, d.facture)).for("update");
  if (!f?.stripe) return { etat: "hors_stripe" };
  const reste = await resteARendre(tx, d.facture);
  // `vu` : ce que l'écran montrait. Un second clic pour une partie du montant voit un autre reste, et ne rend rien de plus.
  if (d.cents > reste || (d.vu !== undefined && d.vu !== reste)) return { etat: "trop", reste };
  const suivi = { amountCents: d.cents, status: "transmis" as const, handledBy: qui.userId, handledAt: new Date() };
  const [attendue] = await tx.update(r).set(suivi).where(and(eq(r.invoiceId, d.facture), eq(r.status, "demande"))).returning({ id: r.id });
  if (attendue) return { etat: "transmis", id: attendue.id };
  const id = uuidV7();
  await tx.insert(r).values({ id, invoiceId: d.facture, reason: d.raison, details: d.motif, ...suivi });
  return { etat: "transmis", id };
}

/** Sous l'identité de l'équipe. Même verrou que `reserver` : une demande est acceptée ou refusée, jamais les deux. */
export async function refuser(tx: Tx, qui: { userId: string }, facture: string, reponse: string): Promise<{ cents: number } | null> {
  await tx.select({ id: t.invoices.id }).from(t.invoices).where(eq(t.invoices.id, facture)).for("update");
  const [d] = await tx.select({ id: r.id, detail: r.details, cents: r.amountCents }).from(r).where(and(eq(r.invoiceId, facture), eq(r.status, "demande"))).for("update");
  if (!d) return null;
  await tx.update(r).set({ status: "refuse", handledBy: qui.userId, handledAt: new Date(), details: joindreReponse(d.detail, reponse) }).where(eq(r.id, d.id));
  return { cents: d.cents };
}

/** Demande l'argent à Stripe. Se rejoue : le numéro de la demande retrouve un remboursement déjà fait. */
export async function transmettre(id: string): Promise<void> {
  const [l] = await avecSysteme("remboursement à transmettre", (tx) =>
    tx.select({ cents: r.amountCents, etat: r.status, raison: r.reason, facture: t.invoices.stripeInvoiceId, total: t.invoices.totalCents, abonnement: t.invoices.subscriptionId, fin: t.invoices.periodEnd, client: t.billingCustomers.stripeCustomerId }).from(r).innerJoin(t.invoices, eq(t.invoices.id, r.invoiceId)).innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.invoices.customerId)).where(eq(r.id, id)),
  );
  if (!l?.facture || !l.client || l.etat !== "transmis") return;
  const p = await passerelleOuverte();
  const fait = await p.rembourser({ facture: l.facture, cents: l.cents, demande: id });
  await avecSysteme("remboursement transmis", (tx) => tx.update(r).set({ stripeRefundId: fait.id }).where(and(eq(r.id, id), isNull(r.stripeRefundId))));
  await relire(l.client);
  // L'écran de l'équipe le dit : tout rendre arrête l'accès. Un double paiement, non : la personne garde l'abonnement qu'elle a payé.
  // Une ancienne facture rendue n'arrête pas la période en cours.
  const enCours = l.fin !== null && l.fin >= new Date().toISOString().slice(0, 10);
  if (l.raison !== "double_paiement" && l.cents === l.total && enCours && l.abonnement) await arreterSiPeriodeRendue(l.abonnement, l.client);
}
/** Tout est rendu : l'abonnement s'arrête aussi, sinon il serait débité au prochain mois. */
async function arreterSiPeriodeRendue(abonnement: string, client: string): Promise<void> {
  const [a] = await avecSysteme("arrêt après remboursement", (tx) => tx.select({ stripe: t.subscriptions.stripeSubscriptionId }).from(t.subscriptions).where(and(eq(t.subscriptions.id, abonnement), inArray(t.subscriptions.status, ["actif", "echec"]))));
  if (!a?.stripe) return;
  await (await passerelleOuverte()).annuler(a.stripe);
  await synchroniser(client);
}

/**
 * L'école paie maintenant pour cette personne : son offre Pro s'arrête et le temps non utilisé est rendu, taxes comprises.
 * Arrêt d'abord, argent ensuite : un arrêt raté se reprend, un remboursement ne part pas tant que l'abonnement court.
 */
export async function arreterPourEcole(userId: string): Promise<{ rendu: number } | null> {
  const x = await relieDe(userId, "pro");
  if (!x) return null;
  const { abonnement: a, client } = x;
  const p = await passerelleOuverte();
  let id: string | null = null;
  let rendu = 0;
  if (a.status === "actif" && a.currentPeriodStart && a.currentPeriodEnd) {
    const part = Math.max(0, Math.min(1, (a.currentPeriodEnd.getTime() - Date.now()) / (a.currentPeriodEnd.getTime() - a.currentPeriodStart.getTime())));
    ({ id, rendu } = await avecSysteme("temps rendu, école sous licence", async (tx) => {
      const [f] = await tx.select({ id: t.invoices.id, total: t.invoices.totalCents }).from(t.invoices).where(and(eq(t.invoices.subscriptionId, a.id), eq(t.invoices.status, "payee"))).orderBy(desc(t.invoices.issuedAt)).limit(1).for("update");
      if (!f) return { id: null, rendu: 0 };
      const [deja] = await tx.select({ id: r.id, cents: r.amountCents }).from(r).where(and(eq(r.invoiceId, f.id), eq(r.details, DETAIL_ECOLE)));
      if (deja) return { id: deja.id, rendu: deja.cents };
      const cents = Math.min(await resteARendre(tx, f.id), Math.floor(f.total * part));
      if (cents <= 0) return { id: null, rendu: 0 };
      const neuf = uuidV7();
      await tx.insert(r).values({ id: neuf, invoiceId: f.id, amountCents: cents, reason: "autre", details: DETAIL_ECOLE, status: "transmis", requestedBy: userId, handledAt: new Date() });
      return { id: neuf, rendu: cents };
    }));
  }
  await p.annuler(a.stripeSubscriptionId);
  await synchroniser(client.stripeCustomerId);
  await noterRaison(a.id, "ecole");
  if (id) await transmettre(id);
  return { rendu };
}
