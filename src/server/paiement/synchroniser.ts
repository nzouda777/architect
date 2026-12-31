import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { ajouterJours, jourIso } from "@/i18n/dates-prof";
import { avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import { GRACE_JOURS } from "./droits";
import { passerelleOuverte, type AbonnementLu, type EtatClient, type FactureLue } from "./passerelle";

// Le seul endroit qui écrit un abonnement ou un reçu. Il relit tout le client chez Stripe, puis écrit ce qu'il a lu :
// un message en double, en retard ou dans le désordre donne donc toujours le même résultat.

const JOUR = 86_400_000;
const VIVANT = ["actif", "echec"];
const motif = "état d'un client relu chez Stripe";

export interface Constat {
  /** Le client de Stripe est à un compte d'ici. */
  connu: boolean;
  /** Facture de Stripe → facture d'ici. */
  factures: Map<string, string>;
}

/** Deux abonnements à la même offre : le plus récent est un doublon. On l'annule et on rend son argent. */
async function retirerDoublons(lu: EtatClient): Promise<boolean> {
  const p = await passerelleOuverte();
  const gardes = new Set<string>();
  let retires = false;
  for (const a of [...lu.abonnements].filter((x) => VIVANT.includes(x.etat)).sort((x, y) => x.cree.getTime() - y.cree.getTime() || (x.id < y.id ? -1 : 1))) {
    if (!a.offre || !gardes.has(a.offre)) {
      if (a.offre) gardes.add(a.offre);
      continue;
    }
    for (const f of lu.factures.filter((x) => x.abonnement === a.id && x.etat === "payee")) {
      const reste = f.total - f.remboursements.filter((r) => r.etat !== "refuse").reduce((n, r) => n + r.cents, 0);
      if (reste > 0) await p.rembourser({ facture: f.id, cents: reste, demande: `doublon-${f.id}` });
    }
    await p.annuler(a.id);
    retires = true;
  }
  return retires;
}

export async function synchroniser(client: string): Promise<Constat> {
  const p = await passerelleOuverte();
  for (let essai = 0; essai < 5; essai++) {
    // L'heure de la base, avant de lire : une lecture commencée plus tôt n'écrase jamais une lecture plus fraîche.
    const [depart] = (await avecSysteme(motif, (tx) => tx.execute<{ le: string; connu: boolean }>(sql`select clock_timestamp()::text as le, exists (select 1 from billing_customers where stripe_customer_id = ${client}) as connu`))).rows;
    if (!depart!.connu) return { connu: false, factures: new Map() };
    let lu = await p.lireClient(client);
    if (await retirerDoublons(lu)) lu = await p.lireClient(client);
    const ecrit = await avecSysteme(motif, (tx) => ecrire(tx, client, lu, depart!.le));
    if (ecrit) return { connu: true, factures: ecrit };
  }
  throw new Error("Client trop souvent modifié");
}

async function ecrire(tx: Tx, stripeClient: string, lu: EtatClient, depart: string): Promise<Map<string, string> | null> {
  const c = t.billingCustomers;
  const [client] = await tx.select({ id: c.id, province: c.province, anonyme: c.anonymizedAt, frais: sql<boolean>`${c.updatedAt} <= ${depart}::timestamptz` }).from(c).where(eq(c.stripeCustomerId, stripeClient)).for("update");
  if (!client) return new Map();
  if (!client.frais) return null;
  const abos = await ecrireAbonnements(tx, client.id, lu);
  const factures = await ecrireFactures(tx, client, lu, abos);
  const carte = [...lu.abonnements].sort((a, b) => Number(VIVANT.includes(b.etat)) - Number(VIVANT.includes(a.etat)) || b.cree.getTime() - a.cree.getTime())[0]?.carte;
  await tx
    .update(c)
    .set({ ...(carte && !client.anonyme ? { paymentMethod: "carte" as const, cardBrand: carte.marque, cardLast4: carte.fin4, cardExpMonth: carte.mois, cardExpYear: carte.annee } : {}), updatedAt: sql`${depart}::timestamptz` })
    .where(eq(c.id, client.id));
  return factures;
}

/** La grâce part du premier refus, pas du message : la relire ne la rallonge pas. */
function echecDe(a: AbonnementLu, factures: readonly FactureLue[]) {
  if (a.etat !== "echec") return { graceUntil: null, nextRetryAt: null };
  const due = factures.filter((f) => f.abonnement === a.id && f.etat === "ouverte").sort((x, y) => x.emiseLe.getTime() - y.emiseLe.getTime())[0];
  return { graceUntil: new Date((due?.emiseLe ?? a.debut).getTime() + GRACE_JOURS * JOUR), nextRetryAt: due?.prochainEssai ?? null };
}

async function ecrireAbonnements(tx: Tx, client: string, lu: EtatClient): Promise<Map<string, string>> {
  const s = t.subscriptions;
  const ids = new Map<string, string>();
  // Les finis d'abord : la base n'accepte qu'un abonnement vivant par offre.
  for (const a of [...lu.abonnements].sort((x, y) => Number(VIVANT.includes(x.etat)) - Number(VIVANT.includes(y.etat)))) {
    if (!a.offre) throw new Error("Prix de Stripe inconnu");
    const valeurs = {
      plan: a.offre, interval: a.rythme, priceCents: a.prixCents, status: a.etat, currentPeriodStart: a.debut, currentPeriodEnd: a.fin,
      cancelAt: a.etat === "arrete" ? null : a.arret, endedAt: a.etat === "arrete" ? (a.finiLe ?? new Date()) : null, ...echecDe(a, lu.factures), updatedAt: new Date(),
    };
    const [l] = await tx
      .insert(s)
      .values({ customerId: client, stripeSubscriptionId: a.id, ...valeurs })
      // La raison d'un arrêt vient de la personne : on la garde tant que l'arrêt tient.
      .onConflictDoUpdate({ target: s.stripeSubscriptionId, set: { ...valeurs, ...(a.etat === "arrete" ? { endedAt: sql`coalesce(${s.endedAt}, excluded.ended_at)` } : a.arret ? {} : { cancelReason: null }) } })
      .returning({ id: s.id });
    ids.set(a.id, l!.id);
  }
  return ids;
}

async function ecrireFactures(tx: Tx, client: { id: string; province: (typeof t.billingCustomers.$inferSelect)["province"] }, lu: EtatClient, abos: Map<string, string>): Promise<Map<string, string>> {
  const f = t.invoices;
  const connues = new Map((await tx.select({ id: f.id, stripe: f.stripeInvoiceId }).from(f).where(eq(f.customerId, client.id))).flatMap((x) => (x.stripe ? [[x.stripe, x.id] as const] : [])));
  const vivants = new Set(lu.abonnements.filter((a) => VIVANT.includes(a.etat)).map((a) => a.id));
  for (const x of [...lu.factures].sort((a, b) => a.emiseLe.getTime() - b.emiseLe.getTime())) {
    const rendu = x.remboursements.filter((r) => r.etat === "rembourse").reduce((n, r) => n + r.cents, 0);
    const etat = {
      status: x.etat === "payee" ? (x.total > 0 && rendu >= x.total ? ("remboursee" as const) : ("payee" as const)) : x.etat === "ouverte" ? (x.essais > 0 ? ("echec" as const) : ("ouverte" as const)) : ("annulee" as const),
      paidAt: x.payeeLe, method: x.fin4 ? ("carte" as const) : null, cardLast4: x.fin4, updatedAt: new Date(),
    };
    let id = connues.get(x.id);
    if (id) await tx.update(f).set(etat).where(eq(f.id, id));
    // Un numéro ne se donne qu'à un paiement fait, ou dû par une personne déjà abonnée. Un premier essai refusé n'en prend pas.
    else if (x.etat === "payee" || (x.etat === "ouverte" && x.abonnement && vivants.has(x.abonnement))) {
      const abonnement = lu.abonnements.find((a) => a.id === x.abonnement);
      id = uuidV7();
      const fin = ajouterJours(jourIso(x.fin), -1);
      const debut = jourIso(x.debut);
      await tx.insert(f).values({
        id, number: await prochainNumero(tx, x.emiseLe), customerId: client.id, subscriptionId: x.abonnement ? (abos.get(x.abonnement) ?? null) : null, stripeInvoiceId: x.id,
        description: abonnement?.offre === "pro" ? "Abonnement Enseignant Pro" : "Abonnement Famille", periodStart: debut, periodEnd: fin < debut ? debut : fin,
        subtotalCents: x.sousTotal, creditCents: x.credit, discountCents: rabaisDe(x, lu), gstCents: x.tps, qstCents: x.tvq, hstCents: x.tvh, totalCents: x.total, province: client.province, issuedAt: x.emiseLe, ...etat,
      });
      connues.set(x.id, id);
    }
    if (id) await ecrireRemboursements(tx, id, x);
  }
  return connues;
}

/** Au plus ce nombre de factures est relu chez Stripe : au-delà, la plus ancienne lue n'est peut-être pas la première. */
const FACTURES_LUES = 24;
/** La part « rabais » du crédit. Une première facture n'a pas de temps à rendre : tout son crédit est un rabais. Ensuite, on ne devine pas. */
function rabaisDe(x: FactureLue, lu: EtatClient): number | null {
  if (x.credit === 0) return 0;
  const premiere = x.abonnement !== null && lu.factures.length < FACTURES_LUES && lu.factures.every((f) => f.abonnement !== x.abonnement || f.emiseLe >= x.emiseLe);
  return premiere ? x.credit : null;
}

/** ARC-2026-01482 : une suite par année, sans trou ni doublon. Le verrou dure jusqu'à la fin de la transaction. */
async function prochainNumero(tx: Tx, le: Date): Promise<string> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('recus'))`);
  const annee = jourIso(le).slice(0, 4);
  const r = await tx.execute<{ n: number }>(sql`select coalesce(max(substring(number from ${`^ARC-${annee}-(\\d+)$`})::int), 0) + 1 as n from invoices`);
  return `ARC-${annee}-${String(r.rows[0]!.n).padStart(5, "0")}`;
}

export async function ecrireRemboursements(tx: Tx, facture: string, x: Pick<FactureLue, "remboursements">): Promise<void> {
  const r = t.refunds;
  for (const lu of x.remboursements) {
    const etat = { status: lu.etat, stripeRefundId: lu.id };
    const demande = lu.demande && /^[0-9a-f-]{36}$/.test(lu.demande) ? lu.demande : null;
    const deja = await tx.update(r).set(etat).where(and(eq(r.invoiceId, facture), demande ? eq(r.id, demande) : eq(r.stripeRefundId, lu.id), inArray(r.status, ["transmis", "rembourse", "refuse"]))).returning({ id: r.id });
    // Fait dans le tableau de bord de Stripe, ou rendu tout seul pour un doublon.
    if (!deja.length) await tx.insert(r).values({ invoiceId: facture, amountCents: lu.cents, reason: lu.demande?.startsWith("doublon-") ? "double_paiement" : "autre", ...etat, handledAt: new Date() }).onConflictDoNothing();
  }
}
