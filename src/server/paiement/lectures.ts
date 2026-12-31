import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { RetardVu } from "@/ecrans/pay/AboEchec/AboEchec";
import type { VueAbonnement } from "@/ecrans/pay/AboGestion/AboGestion";
import { PRIX, type Offre } from "@/ecrans/pay/prix";
import { calculerTaxes, ecrireCents, type Province } from "@/ecrans/site/licence";
import { dateLongue } from "@/i18n/echeance";
import { ecrireJour, jourCourt, jourIso, jourMois, moisIso } from "@/i18n/dates-prof";
import type { QuiAdulte } from "@/server/acces/cadre";
import { t, type Tx } from "@/server/db";
import { mesEnfants } from "@/server/fam/lectures";
import { droits, type AbonnementOuvert } from "./droits";
import { sansStripe } from "./passerelle";
import { ecrireCompte } from "./recus";
import { lireReponse } from "./refus";
import { ecrireEssais } from "./relances";
import { resteARendre } from "./remboursements";

// Ce que les écrans d'abonnement montrent. Lu sous l'identité de la personne : la base ne rend que ses lignes.

const JOUR = 86_400_000;
/** Le dernier jour d'accès : la veille du prochain paiement. */
export const dernierJour = (fin: Date): string => ecrireJour(new Date(fin.getTime() - JOUR));
export const avecTaxes = (cents: number, province: Province): number => cents + calculerTaxes(cents, province);
/** « 29 déc. 2026 ». */
export const jourAnnee = (d: Date) => `${jourCourt(d)} ${new Intl.DateTimeFormat("fr-CA", { timeZone: "America/Toronto", year: "numeric" }).format(d)}`;

/** « de janvier », « d'avril ». */
export const deMois = (iso: string): string => {
  const m = moisIso(iso);
  return /^[aeiou]/.test(m) ? `d'${m}` : `de ${m}`;
};

const facturesDe = (tx: Tx, qui: { userId: string }, offre: Offre) => {
  const [f, c, s] = [t.invoices, t.billingCustomers, t.subscriptions];
  return tx.select({ f }).from(f).innerJoin(c, eq(c.id, f.customerId)).innerJoin(s, eq(s.id, f.subscriptionId)).where(and(eq(c.userId, qui.userId), eq(s.plan, offre), inArray(f.status, ["payee", "remboursee", "echec"]))).orderBy(desc(f.issuedAt), desc(f.number)).limit(60);
};
export const clientLu = async (tx: Tx, qui: { userId: string }) => (await tx.select().from(t.billingCustomers).where(eq(t.billingCustomers.userId, qui.userId)))[0] ?? null;
/** Cette personne a-t-elle déjà eu cette offre ? */
export const etaitAbonne = async (tx: Tx, qui: { userId: string }, offre: Offre): Promise<boolean> =>
  (await tx.select({ id: t.subscriptions.id }).from(t.subscriptions).innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.subscriptions.customerId)).where(and(eq(t.billingCustomers.userId, qui.userId), eq(t.subscriptions.plan, offre), eq(t.subscriptions.status, "arrete"))).limit(1)).length > 0;
export const ouvertDe = async (tx: Tx, qui: { userId: string }, offre: Offre, maintenant: Date): Promise<AbonnementOuvert | null> => {
  const d = await droits(tx, qui, maintenant);
  return offre === "pro" ? d.pro : d.abonnementFamille;
};

export async function lireAbonnement(tx: Tx, qui: { userId: string }, offre: Offre, maintenant: Date): Promise<VueAbonnement> {
  const d = await droits(tx, qui, maintenant);
  const a = offre === "pro" ? d.pro : d.abonnementFamille;
  // Un abonnement payé, ou la licence de l'école, passe avant un cadeau.
  const cadeau = a || (offre === "pro" && d.enseignant === "ecole") ? null : d.offerts[offre];
  const c = await clientLu(tx, qui);
  const recus = (await facturesDe(tx, qui, offre)).map(({ f }) => ({ numero: f.number, date: jourAnnee(f.paidAt ?? f.issuedAt), montant: ecrireCents(f.totalCents), etat: f.status as "payee" | "remboursee" | "echec" }));
  return {
    offert: cadeau ? dateLongue(cadeau.fin) : null,
    bientot: await sansStripe(),
    recus,
    carte: a && c?.cardLast4 && c.cardExpMonth && c.cardExpYear ? { fin: c.cardLast4, expiration: `${String(c.cardExpMonth).padStart(2, "0")} / ${String(c.cardExpYear % 100).padStart(2, "0")}` } : null,
    abonnement:
      a && a.fin
        ? {
            offre,
            rythme: a.rythme,
            montant: ecrireCents(avecTaxes(a.cents, a.province as Province)),
            prochainPaiement: ecrireJour(a.fin),
            etat: a.echec ? { genre: "echec", jusquAu: ecrireJour(a.echec.jusquAu) } : a.arret ? { genre: "arret", jusquAu: dernierJour(a.arret) } : { genre: "actif" },
          }
        : null,
  };
}

/** Le prénom, si la personne suit un seul enfant. Sinon l'écran parle de « vos enfants », ou de personne. */
export async function enfantsDe(tx: Tx, qui: QuiAdulte): Promise<{ prenom: string; nombre: number }> {
  const l = await mesEnfants(tx, qui.userId);
  return { prenom: l.length === 1 ? l[0]!.prenom : "", nombre: l.length };
}

/** Ce qui est dû. Un seul geste règle toutes les factures en retard du client : l'écran montre leur somme. */
export async function lireRetard(tx: Tx, qui: { userId: string }, offre: Offre, maintenant: Date): Promise<RetardVu | null> {
  const a = await ouvertDe(tx, qui, offre, maintenant);
  if (!a?.echec) return null;
  const [f, c, s] = [t.invoices, t.billingCustomers, t.subscriptions];
  const l = await tx.select({ f, carte: c.cardLast4 }).from(f).innerJoin(c, eq(c.id, f.customerId)).innerJoin(s, eq(s.id, f.subscriptionId)).where(and(eq(c.userId, qui.userId), eq(s.status, "echec"), eq(f.status, "echec"))).orderBy(desc(f.issuedAt));
  if (!l.length) return null;
  // Le refus date du renouvellement : c'est le début de la période qui n'est pas payée.
  const refuseLe = a.debut ?? l[0]!.f.issuedAt;
  return {
    total: ecrireCents(l.reduce((n, x) => n + x.f.totalCents, 0)),
    carte: l[0]!.carte ?? l[0]!.f.cardLast4,
    deMois: deMois(jourIso(refuseLe)),
    refuseLe: jourMois(refuseLe),
    jusquAu: ecrireJour(a.echec.jusquAu),
    jusquAuCourt: jourMois(a.echec.jusquAu),
    essais: ecrireEssais(refuseLe, a.echec.prochainEssai && a.echec.prochainEssai > maintenant ? a.echec.prochainEssai : null),
  };
}

/** Le dernier paiement passé, pour les pages « merci ». Elles ne donnent aucun droit : elles montrent ce que la base sait déjà. */
export async function lireDernier(tx: Tx, qui: { userId: string }, offre: Offre, maintenant: Date) {
  const a = await ouvertDe(tx, qui, offre, maintenant);
  const f = (await facturesDe(tx, qui, offre)).find((x) => x.f.status === "payee")?.f;
  const c = await clientLu(tx, qui);
  if (!a?.fin || !f || !c || f.subscriptionId !== a.id) return null;
  return {
    numero: f.number,
    rythme: a.rythme,
    courriel: c.billingEmail,
    prochain: ecrireJour(a.fin),
    ...ecrireCompte(f),
  };
}

/** Les paiements qu'on peut demander de rembourser : payés, pas déjà rendus, sans demande en cours. */
export async function lireRemboursables(tx: Tx, qui: { userId: string }): Promise<{ id: string; date: Date; total: number }[]> {
  const [f, c] = [t.invoices, t.billingCustomers];
  const l = await tx
    .select({ id: f.id, le: f.paidAt, emise: f.issuedAt, total: f.totalCents })
    .from(f)
    .innerJoin(c, eq(c.id, f.customerId))
    .where(and(eq(c.userId, qui.userId), eq(f.status, "payee"), sql`not exists (select 1 from ${t.refunds} r where r.invoice_id = ${sql.raw('"invoices"."id"')} and r.status = 'demande')`))
    .orderBy(desc(f.issuedAt))
    .limit(24);
  const r = [];
  for (const x of l) if ((await resteARendre(tx, x.id)) > 0) r.push({ id: x.id, date: x.le ?? x.emise, total: x.total });
  return r;
}
export async function lireDemande(tx: Tx, qui: { userId: string }) {
  const [r, f] = [t.refunds, t.invoices];
  const [l] = await tx.select({ cents: r.amountCents, etat: r.status, detail: r.details, le: f.paidAt, emise: f.issuedAt }).from(r).innerJoin(f, eq(f.id, r.invoiceId)).where(eq(r.requestedBy, qui.userId)).orderBy(desc(r.createdAt)).limit(1);
  return l ? { cents: l.cents, etat: l.etat, reponse: l.etat === "refuse" ? lireReponse(l.detail) : null, paye: l.le ?? l.emise } : null;
}
export const prixAffiches = (offre: Offre) => ({ mois: ecrireCents(PRIX[offre].mois), an: ecrireCents(PRIX[offre].an), parMois: ecrireCents(Math.round(PRIX[offre].an / 12)) });
