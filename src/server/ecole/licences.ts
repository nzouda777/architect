import "server-only";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { DonneesFacture } from "@/ecrans/ecole/EcoFacture/EcoFacture";
import type { DonneesLicence } from "@/ecrans/ecole/EcoLicence/EcoLicence";
import { detaillerTaxes, ecrireCents, ecrireTaxe, PRIX_ELEVE_CENTS, type Province } from "@/ecrans/site/licence";
import { dateLongue, joursAvant } from "@/i18n/echeance";
import type { QuiAdulte } from "@/server/acces/cadre";
import { avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { decalerJour, momentLocal } from "@/server/temps-de-jeu";
import { enRetard, factureOuverte } from "@/server/paiement/ecoles";
import { sansStripe } from "@/server/paiement/passerelle";
import { recuPermis, taxesPercues, vendeur } from "@/server/paiement/recus";
import { BIENTOT, cadreEcole, ecoleCourante, licenceActuelle, lireSynthese, type Ecole } from "./lectures";

// Licence et factures d'une école. Aucun paiement ici : `src/server/paiement/ecoles.ts` ouvre la licence une fois la facture payée.

type Facture = typeof t.invoices.$inferSelect;
const facturesDe = (tx: Tx, ecole: string) =>
  tx.select({ f: t.invoices }).from(t.invoices).innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.invoices.customerId)).where(and(eq(t.billingCustomers.schoolId, ecole), ne(t.invoices.status, "annulee"))).orderBy(desc(t.invoices.issuedAt), desc(t.invoices.number));

export async function lireLicence(tx: Tx, qui: QuiAdulte): Promise<DonneesLicence> {
  const ecole = await ecoleCourante(tx, qui);
  const l = await licenceActuelle(tx, ecole.id);
  const s = await lireSynthese(tx, ecole.id);
  const jours = l ? joursAvant(l.fin, maintenant()) : null;
  return {
    ...cadreEcole(qui),
    province: ecole.province,
    bientot: await sansStripe(),
    eleves: Math.max(1, s.eleves || (l?.places ?? 1)),
    licence: l && jours !== null ? { fin: dateLongue(l.fin), etat: jours < 0 ? "finie" : jours <= BIENTOT ? "bientot" : "active" } : null,
    factures: (await facturesDe(tx, ecole.id)).map(({ f }) => ({ numero: f.number, date: dateLongue(f.issuedAt), statut: enRetard(f) ? "retard" : f.status })),
  };
}

const ajouterUnAn = (jour: string) => {
  const [a, m, j] = jour.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a + 1, m - 1, j)).toISOString().slice(0, 10);
};
/** Délai de paiement d'une école. */
const JOURS_FACTURE = 30;

export type Demande = { etat: "prete"; id: string; numero: string } | { etat: "deja_payee" } | { etat: "en_cours" } | { etat: "adresse" };
/**
 * Prépare la facture du renouvellement. Le prix, les taxes et les dates viennent du serveur ; l'écran ne donne qu'un nombre d'élèves.
 * Redemander la même facture rend la même : deux clics ne créent pas deux factures.
 */
export async function demanderFacture(ecole: Ecole, courriel: string, eleves: number): Promise<Demande> {
  const facturation = ecole.billingEmail ?? courriel;
  if (!ecole.billingAddress) return { etat: "adresse" };
  return avecSysteme("facture d'une licence d'école", async (tx) => {
    // Un seul numéro à la fois, pour toutes les écoles : la suite des factures n'a ni trou ni doublon.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('factures-ecole'))`);
    const [l, f, c] = [t.licences, t.invoices, t.billingCustomers];
    const actuelle = await licenceActuelle(tx, ecole.id);
    const aujourdhui = momentLocal(maintenant()).jour;
    const debut = actuelle && actuelle.fin >= aujourdhui ? decalerJour(actuelle.fin, 1) : aujourdhui;
    const fin = decalerJour(ajouterUnAn(debut), -1);
    // L'année qui vient est déjà payée : rien à demander avant qu'elle commence.
    if (actuelle && actuelle.debut > aujourdhui) return { etat: "deja_payee" };
    const attendues = await tx.select().from(l).where(and(eq(l.schoolId, ecole.id), eq(l.status, "a_payer")));
    for (const a of attendues) {
      const [facture] = await tx.select().from(f).where(and(eq(f.licenceId, a.id), inArray(f.status, ["ouverte", "en_attente", "echec"]))).limit(1);
      if (facture?.status === "en_attente") return { etat: "en_cours" };
      // La même demande un autre jour rend la même facture : une école en a une seule entre les mains.
      if (facture && a.seats === eleves && (a.startsOn === debut || (a.startsOn < debut && a.endsOn > aujourdhui))) return { etat: "prete", id: facture.id, numero: facture.number };
      // Déjà envoyée au service de paiement : lui seul peut l'annuler.
      if (facture?.stripeInvoiceId) return { etat: "en_cours" };
      if (facture) await tx.update(f).set({ status: "annulee", updatedAt: new Date() }).where(eq(f.id, facture.id));
      await tx.update(l).set({ status: "annulee", updatedAt: new Date() }).where(eq(l.id, a.id));
    }
    const [client] = await tx.insert(c).values({ schoolId: ecole.id, billingEmail: facturation, province: ecole.province, paymentMethod: "facture" }).onConflictDoUpdate({ target: c.schoolId, set: { billingEmail: facturation, province: ecole.province, updatedAt: new Date() } }).returning({ id: c.id });
    const licenceId = uuidV7();
    await tx.insert(l).values({ id: licenceId, schoolId: ecole.id, seats: eleves, pricePerSeatCents: PRIX_ELEVE_CENTS, startsOn: debut, endsOn: fin });
    const sousTotal = eleves * PRIX_ELEVE_CENTS;
    const taxes = detaillerTaxes(sousTotal, ecole.province);
    const cents = (...noms: string[]) => taxes.filter((x) => noms.includes(x.nom)).reduce((n, x) => n + x.cents, 0);
    const [suite] = (await tx.execute<{ n: number }>(sql`select coalesce(max(substring(number from '^ARC-E-(\\d+)$')::int), 0) + 1 as n from invoices`)).rows;
    const numero = `ARC-E-${String(suite!.n).padStart(4, "0")}`;
    const emise = new Date();
    const id = uuidV7();
    await tx.insert(f).values({
      id, number: numero, customerId: client!.id, licenceId, description: `Licence école, ${eleves} élèves à 5\u00a0$`, periodStart: debut, periodEnd: fin,
      // `qst_cents` garde toute taxe provinciale. La base en tire elle-même la TVP seule, `pst_cents`, d'après la province.
      subtotalCents: sousTotal, gstCents: cents("TPS"), qstCents: cents("TVQ", "TVP"), hstCents: cents("TVH"), totalCents: sousTotal + taxes.reduce((n, x) => n + x.cents, 0),
      province: ecole.province, issuedAt: emise, dueAt: new Date(emise.getTime() + JOURS_FACTURE * 86_400_000),
    });
    return { etat: "prete", id, numero };
  });
}

function lignesTaxes(f: Facture) {
  const percues = taxesPercues(f);
  const taux = detaillerTaxes(f.subtotalCents - f.creditCents, f.province as Province);
  const nom = (n: string) => ecrireTaxe(taux.find((x) => x.nom === n) ?? { nom: n as "TPS", taux: 0, cents: 0 });
  return [
    { nom: nom("TPS"), cents: percues.TPS },
    { nom: nom("TVQ"), cents: percues.TVQ },
    { nom: nom("TVP"), cents: percues.TVP },
    { nom: nom("TVH"), cents: percues.TVH },
  ].filter((x) => x.cents > 0);
}
/** La facture, si elle est à mon école. Une autre répond comme une facture qui n'existe pas. */
export async function lireFacture(tx: Tx, qui: QuiAdulte, numero: string): Promise<DonneesFacture | null> {
  if (!/^ARC-E-\d{4,8}$/.test(numero)) return null;
  const ecole = await ecoleCourante(tx, qui);
  const f = (await facturesDe(tx, ecole.id)).find((x) => x.f.number === numero)?.f;
  const v = vendeur();
  if (!f || !recuPermis(v)) return null;
  return {
    numero: f.number,
    vendeur: { nom: v.nom, adresse: v.adresse, taxes: v.taxes },
    date: dateLongue(f.issuedAt),
    statut: enRetard(f) ? "retard" : f.status,
    echeance: f.dueAt ? dateLongue(f.dueAt) : null,
    payeeLe: f.paidAt ? dateLongue(f.paidAt) : null,
    client: { nom: ecole.name, adresse: ecole.billingAddress ?? "", bon: f.purchaseOrder },
    ligne: f.description,
    sousTotal: ecrireCents(f.subtotalCents - f.creditCents),
    taxes: lignesTaxes(f).map((x) => ({ nom: x.nom, montant: ecrireCents(x.cents) })),
    total: ecrireCents(f.totalCents),
    pdf: `/factures/${f.number}/pdf`,
  };
}

export interface APayer {
  numero: string;
  eleves: number;
  total: string;
  du: string;
  au: string;
}
/** La facture à payer de mon école. `null` : rien à payer. */
export async function lireAPayer(tx: Tx, qui: QuiAdulte): Promise<APayer | null> {
  const x = await factureOuverte(tx, (await ecoleCourante(tx, qui)).id);
  return x && { numero: x.facture.number, eleves: x.places, total: ecrireCents(x.facture.totalCents), du: dateLongue(x.debut), au: dateLongue(x.fin) };
}
/** Une facture payée de mon école, pour l'écran qui suit le paiement. */
export async function lirePayee(tx: Tx, qui: QuiAdulte, id: string): Promise<{ numero: string; total: string; au: string; courriel: string; premiere: boolean } | null> {
  const ecole = await ecoleCourante(tx, qui);
  const [f, l, c] = [t.invoices, t.licences, t.billingCustomers];
  const [x] = await tx.select({ numero: f.number, total: f.totalCents, au: l.endsOn, courriel: c.billingEmail }).from(f).innerJoin(l, eq(l.id, f.licenceId)).innerJoin(c, eq(c.id, f.customerId)).where(and(eq(f.id, id), eq(c.schoolId, ecole.id), eq(f.status, "payee")));
  if (!x) return null;
  const actives = await tx.select({ id: l.id }).from(l).where(and(eq(l.schoolId, ecole.id), eq(l.status, "active")));
  return { numero: x.numero, total: ecrireCents(x.total), au: dateLongue(x.au), courriel: x.courriel, premiere: actives.length < 2 };
}
