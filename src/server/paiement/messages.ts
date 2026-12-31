import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { avecSysteme, t } from "@/server/db";
import { finirSessionCarte } from "./carte";
import { annoncerSansBloquer } from "./courriels";
import { passerelleOuverte, TYPES_MESSAGES, type MessageLu } from "./passerelle";
import { relire } from "./ecoles";

// Un message signé de Stripe : noté tout de suite, traité après la réponse. Il ne dit jamais « voici l'état » : il dit « relis ce client ».
// Reçu deux fois, il n'agit qu'une fois. En échec ou perdu, `rattrapage.ts` le reprend.

const EFFETS: Record<string, string> = {
  "checkout.session.completed": "Paiement terminé",
  "invoice.paid": "Accès ouvert",
  "invoice.payment_failed": "Accès maintenu 14 jours",
  "invoice.payment_action_required": "Vérification demandée par la banque",
  "customer.subscription.created": "Abonnement créé",
  "customer.subscription.updated": "Abonnement mis à jour",
  "customer.subscription.deleted": "Abonnement terminé",
  "charge.refunded": "Remboursement noté",
  "refund.updated": "Remboursement noté",
  "refund.failed": "Remboursement refusé par la banque",
  "charge.dispute.created": "Litige à traiter dans Stripe",
};
const estTraite = (type: string) => (TYPES_MESSAGES as readonly string[]).includes(type);

/** Note le message. Faux : déjà reçu, rien à faire. */
export async function noterMessage(m: Pick<MessageLu, "id" | "type">): Promise<boolean> {
  const l = await avecSysteme("message de Stripe reçu", (tx) => tx.insert(t.stripeEvents).values({ id: m.id.slice(0, 255), type: m.type.slice(0, 100) }).onConflictDoNothing().returning({ id: t.stripeEvents.id }));
  return l.length > 0;
}

/** Relit le client concerné et écrit ce qui est vrai maintenant. Se rejoue sans dommage. */
export async function traiterMessage(m: MessageLu): Promise<void> {
  const e = t.stripeEvents;
  try {
    let effet = "Aucun effet";
    let facture: string | null = null;
    let aAnnoncer: string | null = null;
    if (estTraite(m.type)) {
      const p = await passerelleOuverte();
      if (m.type === "checkout.session.completed" && m.session) await finirSessionCarte(m.session);
      const client = m.client || (m.charge ? (await p.clientDeCharge(m.charge)).client : null);
      aAnnoncer = client;
      const constat = client ? await relire(client) : null;
      effet = constat?.connu ? (EFFETS[m.type] ?? effet) : "Client inconnu";
      facture = m.facture ? (constat?.factures.get(m.facture) ?? null) : null;
    }
    await avecSysteme("message de Stripe traité", async (tx) => {
      const fait = await tx.update(e).set({ status: "traite", effect: effet, invoiceId: facture, processedAt: sql`now()` }).where(and(eq(e.id, m.id), inArray(e.status, ["recu", "echec"]))).returning({ id: e.id });
      if (fait.length && m.type === "charge.dispute.created") await tx.insert(t.auditLog).values({ actorKind: "systeme", action: "litige_recu", targetKind: "message_stripe", after: { message: m.id } });
    });
    if (aAnnoncer) await annoncerSansBloquer({ client: aAnnoncer });
  } catch (x) {
    // Ni identifiant ni contenu : seulement le genre de message et le nom de l'erreur.
    console.error(`Message de Stripe « ${estTraite(m.type) ? m.type : "autre"} » à reprendre`, x instanceof Error ? x.name : "");
    await avecSysteme("message de Stripe en échec", (tx) => tx.update(e).set({ status: "echec" }).where(and(eq(e.id, m.id), inArray(e.status, ["recu", "echec"]))));
  }
}
