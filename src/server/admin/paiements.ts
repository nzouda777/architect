import "server-only";
import { and, desc, eq, ne } from "drizzle-orm";
import type { DonneesRembourse } from "@/ecrans/admin/AdmRembourse/AdmRembourse";
import type { DonneesPaiement } from "@/ecrans/admin/AdmPaiement/AdmPaiement";
import { peutFaire } from "@/ecrans/admin/roles";
import { ecrireCents, PROVINCES_NOMS } from "@/ecrans/site/licence";
import { heure } from "@/i18n/dates";
import { dateLongue } from "@/i18n/echeance";
import type { Adulte } from "@/server/acces/identite";
import { t, type Tx } from "@/server/db";
import { enRetard, estAPayer } from "@/server/paiement/ecoles";
import { resteARendre } from "@/server/paiement/remboursements";
import { texte } from "./commun";

// Lecture seule. Le geste est dans `src/server/actions/pay-equipe.ts`.

const f = (cle: string, v?: Record<string, string>) => texte(`AdmPaiement.${cle}` as never, v as never) as string;
const TONS = { ouverte: "attente", en_attente: "attente", payee: "reussite", echec: "alerte", remboursee: "neutre", annulee: "neutre" } as const;

export async function lirePaiement(tx: Tx, qui: Adulte, id: string): Promise<DonneesPaiement> {
  const [i, c] = [t.invoices, t.billingCustomers];
  const [l] = await tx
    .select({ f: i, personne: t.users.name, ecole: t.schools.name, offre: t.subscriptions.plan, rythme: t.subscriptions.interval })
    .from(i)
    .innerJoin(c, eq(c.id, i.customerId))
    .leftJoin(t.users, eq(t.users.id, c.userId))
    .leftJoin(t.schools, eq(t.schools.id, c.schoolId))
    .leftJoin(t.subscriptions, eq(t.subscriptions.id, i.subscriptionId))
    .where(eq(i.id, id));
  if (!l) throw new Error("Paiement illisible");
  const x = l.f;
  const messages = await tx.select({ id: t.stripeEvents.id, type: t.stripeEvents.type, effet: t.stripeEvents.effect, le: t.stripeEvents.receivedAt }).from(t.stripeEvents).where(eq(t.stripeEvents.invoiceId, id)).orderBy(desc(t.stripeEvents.receivedAt)).limit(50);
  const remboursements = await tx.select({ id: t.refunds.id, cents: t.refunds.amountCents, raison: t.refunds.reason, detail: t.refunds.details, etat: t.refunds.status, le: t.refunds.createdAt }).from(t.refunds).where(eq(t.refunds.invoiceId, id)).orderBy(t.refunds.createdAt);
  const reste = await resteARendre(tx, id);
  const demande = remboursements.find((r) => r.etat === "demande");
  // Une taxe provinciale hors Québec est dans la même colonne que la TVQ.
  const taxes = [x.gstCents ? "TPS" : "", x.qstCents ? (x.province === "QC" ? "TVQ" : "TVP") : "", x.hstCents ? "TVH" : ""].filter(Boolean);
  const moyen = x.method === "carte" ? { nom: f("carte"), valeur: x.cardLast4 ? f("finit", { fin: x.cardLast4 }) : f("moyens.carte") } : { nom: f("moyen"), valeur: x.method ? f(`moyens.${x.method}`) : f("aucun") };
  return {
    id,
    client: l.personne || l.ecole || f("efface"),
    resume: `${ecrireCents(x.totalCents)}, ${dateLongue(x.paidAt ?? x.issuedAt)}`,
    lignes: [
      { nom: f("offre"), valeur: l.offre ? f(`offres.${l.offre}.${l.rythme ?? "mois"}`) : x.description },
      { nom: f("avant"), valeur: ecrireCents(x.subtotalCents - x.creditCents) },
      { nom: `${taxes.join(` ${f("et")} `) || f("sansTaxe")}, ${PROVINCES_NOMS[x.province]}`, valeur: ecrireCents(x.gstCents + x.qstCents + x.hstCents) },
      moyen,
    ],
    statut: enRetard(x) ? { texte: f("statuts.retard"), ton: "alerte" } : { texte: f(`statuts.${x.status}`), ton: TONS[x.status] },
    remboursements: remboursements.map((r) => ({ id: r.id, titre: f(`remboursements.${r.etat}`), date: dateLongue(r.le), montant: ecrireCents(r.cents) })),
    messages: messages.map((m) => ({ id: m.id, heure: heure(m.le), type: m.type, effet: m.effet ?? f("sansEffet") })),
    virement: l.ecole && x.licenceId && estAPayer(x) && peutFaire(qui.roles, "noterVirement") ? ecrireCents(x.totalCents) : null,
    rendre: reste > 0 && peutFaire(qui.roles, "rembourser") ? { reste, demande: demande ? { raison: f(`raisonsClient.${demande.raison}`), detail: demande.detail, choix: demande.raison === "autre" ? "change_avis" : demande.raison } : null } : null,
  };
}

/** Le dernier remboursement lancé par l'équipe ou par une règle. Une simple demande n'en est pas un. */
export async function lireRembourse(tx: Tx, id: string): Promise<DonneesRembourse | null> {
  const [r, i, c] = [t.refunds, t.invoices, t.billingCustomers];
  const [l] = await tx
    .select({ cents: r.amountCents, etat: r.status, stripe: r.stripeRefundId, fin: i.cardLast4, personne: t.users.name, ecole: t.schools.name })
    .from(r)
    .innerJoin(i, eq(i.id, r.invoiceId))
    .innerJoin(c, eq(c.id, i.customerId))
    .leftJoin(t.users, eq(t.users.id, c.userId))
    .leftJoin(t.schools, eq(t.schools.id, c.schoolId))
    .where(and(eq(r.invoiceId, id), ne(r.status, "demande")))
    .orderBy(desc(r.handledAt), desc(r.createdAt))
    .limit(1);
  if (!l) return null;
  return { montant: ecrireCents(l.cents), client: l.personne || l.ecole || f("efface"), fin: l.fin, etat: l.etat === "refuse" ? "refuse" : l.stripe ? "transmis" : "attente" };
}
