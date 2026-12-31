import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { ecrireCents, ecrireTaxe, detaillerTaxes, PROVINCES_NOMS, type Credit } from "@/ecrans/site/licence";
import type { DonneesRecu } from "@/ecrans/pay/AboRecu/AboRecu";
import { ecrireJour } from "@/i18n/dates-prof";
import { messages } from "@/messages";
import { t, type Tx } from "@/server/db";
import { modeLocal, reglages } from "@/server/securite/env";

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "pay.AboRecu" });
const midi = (jour: string) => new Date(`${jour}T17:00:00Z`);

export interface Vendeur {
  nom: string;
  adresse: string;
  taxes: string;
  complet: boolean;
}
/** Qui vend. Un renseignement qui manque reste un repère visible : aucun numéro n'est inventé. */
export function vendeur(): Vendeur {
  const { VENDEUR_NOM: nom, VENDEUR_ADRESSE: adresse, VENDEUR_TPS: tps, VENDEUR_TVQ: tvq } = reglages();
  return { nom: nom ?? texte("sansNom"), adresse: adresse ?? texte("sansAdresse"), taxes: texte("numeros", { tps: tps ?? texte("sansNumero"), tvq: tvq ?? texte("sansNumero") }), complet: Boolean(nom && adresse && tps && tvq) };
}
/** En ligne, un reçu sans vendeur complet ne sort pas. `env.ts` refuse déjà de démarrer ainsi en production : ceci est la seconde barrière. */
export const recuPermis = (v: Pick<Vendeur, "complet">): boolean => v.complet || modeLocal();

type Facture = typeof t.invoices.$inferSelect;
/** Les taxes perçues, chacune sous son nom : la TVP d'une province n'est pas la TVQ. */
export const taxesPercues = (x: Facture) => {
  const tvp = x.pstCents ?? 0;
  return { TPS: x.gstCents, TVH: x.hstCents, TVQ: x.qstCents - tvp, TVP: tvp };
};
/** Les lignes d'argent d'une facture, les mêmes sur le reçu, l'écran « merci » et le courriel. */
export function ecrireCompte(x: Facture): { sousTotal: string; credit: Credit | null; taxes: { nom: string; montant: string }[]; total: string } {
  const percues = taxesPercues(x);
  const genre = x.discountCents === x.creditCents ? "rabais" : x.discountCents === 0 ? "temps" : "mixte";
  return {
    sousTotal: ecrireCents(x.subtotalCents),
    credit: x.creditCents ? { genre, montant: `−${ecrireCents(x.creditCents)}` } : null,
    taxes: detaillerTaxes(x.subtotalCents - x.creditCents, x.province).map((y) => ({ nom: ecrireTaxe(y), montant: ecrireCents(percues[y.nom]) })),
    total: ecrireCents(x.totalCents),
  };
}

/** Le reçu d'une personne. Celui d'une autre n'existe pas pour elle. */
export async function lireRecu(tx: Tx, qui: { userId: string }, numero: string): Promise<DonneesRecu | null> {
  const [f, c] = [t.invoices, t.billingCustomers];
  const [l] = await tx
    .select({ f, courriel: c.billingEmail, codePostal: c.postalCode, nom: t.users.name, offre: t.subscriptions.plan })
    .from(f)
    .innerJoin(c, eq(c.id, f.customerId))
    .innerJoin(t.users, eq(t.users.id, c.userId))
    .innerJoin(t.subscriptions, eq(t.subscriptions.id, f.subscriptionId))
    .where(and(eq(f.number, numero), eq(c.userId, qui.userId), inArray(f.status, ["payee", "remboursee"])));
  if (!l) return null;
  const x = l.f;
  const v = vendeur();
  if (!recuPermis(v)) return null;
  const rendus = await tx.select({ cents: t.refunds.amountCents }).from(t.refunds).where(and(eq(t.refunds.invoiceId, x.id), eq(t.refunds.status, "rembourse")));
  const rendu = rendus.reduce((n, r) => n + r.cents, 0);
  return {
    numero: x.number,
    offre: l.offre === "pro" ? "pro" : "famille",
    rembourse: x.status === "remboursee",
    client: { nom: l.nom, courriel: l.courriel, lieu: [PROVINCES_NOMS[x.province], l.codePostal].filter(Boolean).join(", ") },
    vendeur: { nom: v.nom, adresse: v.adresse, taxes: v.taxes },
    ligne: x.periodStart && x.periodEnd ? texte("periode", { description: x.description, du: ecrireJour(midi(x.periodStart)), au: ecrireJour(midi(x.periodEnd)) }) : x.description,
    ...ecrireCompte(x),
    rendu: rendu ? `−${ecrireCents(rendu)}` : null,
    carte: x.cardLast4,
    date: ecrireJour(x.paidAt ?? x.issuedAt),
  };
}
