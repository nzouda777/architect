import "server-only";
import { and, count, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { ajouterJours, jourIso, jourMoisIso } from "@/i18n/dates-prof";
import type { Qui } from "@/server/prof-a/commun";
import { t, type Tx } from "@/server/db";
import { consommerQuota } from "@/server/db/quotas";

// Ce que l'offre permet ce mois-ci. Tout vient de la base : offre, bornes réglées par l'équipe, compteurs.

/** « 5 exports par mois » pour l'offre gratuite (docs/fonctionnalites.md). */
export const EXPORTS_GRATUITS = 5;
export const PRIX_PRO_CENTS = 899;

export interface Offre {
  genre: "gratuite" | "pro" | "ecole";
  /** Premier jour de la période du compteur, et jour où il repart. */
  periode: string;
  repart: string;
  jeux: { max: number; utilises: number };
  exports: { max: number | null; utilises: number };
  abonnement: { interval: "mois" | "an"; cents: number; province: string | null; fin: Date | null; arret: Date | null; echec: boolean } | null;
  jeuxPro: number;
}

const moisSuivant = (iso: string): string => `${ajouterJours(`${iso.slice(0, 7)}-28`, 4).slice(0, 7)}-01`;
/** Le même jour chaque mois, ou le dernier jour d'un mois plus court. */
function anniversaire(debut: string, mois: number): string {
  const [a, m, j] = debut.split("-").map(Number) as [number, number, number];
  const dernier = new Date(Date.UTC(a, m - 1 + mois + 1, 0));
  dernier.setUTCDate(Math.min(j, dernier.getUTCDate()));
  return dernier.toISOString().slice(0, 10);
}
/** Le mois d'abonnement en cours. Un abonnement d'un an a aussi un compteur par mois. */
export function periodeAbonnement(debut: string, aujourdhui: string): { periode: string; repart: string } {
  let n = 0;
  while (n < 1200 && anniversaire(debut, n + 1) <= aujourdhui) n++;
  return { periode: anniversaire(debut, n), repart: anniversaire(debut, n + 1) };
}

export async function lireOffre(tx: Tx, qui: Pick<Qui, "userId">, maintenant: Date): Promise<Offre> {
  const jour = jourIso(maintenant);
  const reglages = new Map((await tx.select().from(t.platformSettings).where(inArray(t.platformSettings.key, ["ia.quota_gratuit", "ia.quota_pro"]))).map((r) => [r.key, r.value]));
  const borne = (cle: string, defaut: number) => {
    const v = reglages.get(cle);
    return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : defaut;
  };
  const s = t.subscriptions;
  const [abo] = await tx
    .select({ interval: s.interval, cents: s.priceCents, debut: s.currentPeriodStart, fin: s.currentPeriodEnd, arret: s.cancelAt, statut: s.status, province: t.billingCustomers.province })
    .from(s)
    .innerJoin(t.billingCustomers, eq(t.billingCustomers.id, s.customerId))
    .where(and(eq(t.billingCustomers.userId, qui.userId), eq(s.plan, "pro"), isNull(s.endedAt), or(eq(s.status, "actif"), and(eq(s.status, "echec"), gt(s.graceUntil, maintenant)))))
    .limit(1);
  const l = t.licences;
  const [ecole] = abo ? [] : await tx.select({ n: count() }).from(l).where(and(eq(l.status, "active"), sql`${l.startsOn} <= ${jour} and ${l.endsOn} >= ${jour}`, sql`${l.schoolId} in (select m.school_id from ${t.memberships} m where m.user_id = ${qui.userId})`));
  const genre = abo ? "pro" : ecole?.n ? "ecole" : "gratuite";
  const { periode, repart } = abo?.debut ? periodeAbonnement(jourIso(abo.debut), jour) : { periode: `${jour.slice(0, 7)}-01`, repart: moisSuivant(jour) };
  const usages = new Map((await tx.select({ compteur: t.usageCounters.counter, n: t.usageCounters.used }).from(t.usageCounters).where(and(eq(t.usageCounters.userId, qui.userId), eq(t.usageCounters.periodStart, periode)))).map((u) => [u.compteur, u.n]));
  const jeuxPro = borne("ia.quota_pro", 60);
  return {
    genre,
    periode,
    repart,
    jeuxPro,
    jeux: { max: genre === "gratuite" ? borne("ia.quota_gratuit", 5) : jeuxPro, utilises: usages.get("jeu_ia") ?? 0 },
    exports: { max: genre === "gratuite" ? EXPORTS_GRATUITS : null, utilises: usages.get("export") ?? 0 },
    abonnement: abo ? { interval: abo.interval, cents: abo.cents, province: abo.province, fin: abo.fin, arret: abo.arret, echec: abo.statut === "echec" } : null,
  };
}

/** L'offre gratuite a créé tous ses jeux du mois : PrfLimite l'explique. */
export const limiteAtteinte = (o: Offre): boolean => o.genre === "gratuite" && o.jeux.utilises >= o.jeux.max;

export const quotaExports = (o: Offre) => ({ max: o.exports.max, reste: Math.max(0, (o.exports.max ?? 0) - o.exports.utilises), repart: jourMoisIso(o.repart) });

/** Prend un export du mois, d'un seul geste dans la base : deux demandes en même temps ne passent pas la limite. `false` : limite atteinte. */
export async function prendreExport(tx: Tx, o: Offre): Promise<boolean> {
  if (o.exports.max === null) return true;
  return (await consommerQuota(tx, { compteur: "export", periode: o.periode, limite: o.exports.max })) !== null;
}
