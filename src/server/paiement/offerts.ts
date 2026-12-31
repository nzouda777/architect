import "server-only";
import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";
import type { Offre } from "@/ecrans/pay/prix";
import { ajouterJours, jourIso } from "@/i18n/dates-prof";
import { t, type Tx } from "@/server/db";

// Offrir et retirer un abonnement. Rien ne passe par Stripe : ni prix, ni facture, ni courriel de paiement.
// La base refuse tout autre rôle que l'administration, et un deuxième cadeau vivant (`offered_plans_vivant_uq`). Les jours sont ceux de Toronto, à l'heure vraie.

const DUREES = { un_mois: 1, trois_mois: 3, un_an: 12 } as const;
export const CHOIX_DUREE = ["un_mois", "trois_mois", "un_an", "date"] as const;
export type Duree = (typeof CHOIX_DUREE)[number];
/** Trois ans au plus : une année mal tapée n'offre pas un siècle. */
export const JOURS_MAX = 1095;

/** Dernier jour compris. Un mois offert le 5 janvier va jusqu'au 4 février ; offert le 31, jusqu'au dernier jour de février. */
export function finDe(debut: string, mois: number): string {
  const [a, m, j] = debut.split("-").map(Number) as [number, number, number];
  const dernier = new Date(Date.UTC(a, m + mois, 0));
  return j > dernier.getUTCDate() ? dernier.toISOString().slice(0, 10) : ajouterJours(new Date(Date.UTC(a, m - 1 + mois, j)).toISOString().slice(0, 10), -1);
}
/** La date de fin demandée, ou `null` si elle est passée ou trop loin. */
export function lireFin(aujourdhui: string, duree: Duree, date: string | null): string | null {
  if (duree !== "date") return finDe(aujourdhui, DUREES[duree]);
  return date && date >= aujourdhui && date <= ajouterJours(aujourdhui, JOURS_MAX) ? date : null;
}

const o = t.offeredPlans;
export const cadeauDe = async (tx: Tx, id: string) => (await tx.select({ compte: o.userId, offre: o.plan, fin: o.endsOn }).from(o).where(eq(o.id, id)))[0] ?? null;
const dansEquipe = async (tx: Tx, compte: string) => (await tx.select({ id: t.staffRoles.id }).from(t.staffRoles).where(and(eq(t.staffRoles.userId, compte), isNull(t.staffRoles.revokedAt))).limit(1)).length > 0;

/** Les offres utiles à ce compte : Pro pour un enseignant, Famille pour un parent. */
export async function offresUtiles(tx: Tx, compte: string): Promise<Offre[]> {
  const [u] = await tx.select({ espaces: t.users.spaces }).from(t.users).where(eq(t.users.id, compte));
  if (!u) return [];
  const [m, g] = [t.memberships, t.guardianships];
  const enseigne = u.espaces.includes("enseignant") || (await tx.select({ id: m.id }).from(m).where(and(eq(m.userId, compte), eq(m.role, "enseignant"), eq(m.status, "actif"))).limit(1)).length > 0;
  const parent = u.espaces.includes("famille") || (await tx.select({ id: g.id }).from(g).where(eq(g.userId, compte)).limit(1)).length > 0;
  return [...(enseigne ? (["pro"] as const) : []), ...(parent ? (["famille"] as const) : [])];
}
/** Un compte ouvert, qui n'est ni celui de la personne connectée ni celui d'un collègue. */
export async function peutRecevoir(tx: Tx, moi: string, compte: string): Promise<"oui" | "equipe" | "ferme"> {
  const [u] = await tx.select({ etat: t.users.status }).from(t.users).where(eq(t.users.id, compte));
  if (!u || (u.etat !== "actif" && u.etat !== "invite")) return "ferme";
  return compte === moi || (await dansEquipe(tx, compte)) ? "equipe" : "oui";
}

export type Offert = { etat: "offert"; id: string; fin: string } | { etat: "deja" | "date" | "equipe" | "ferme" | "espace" };
export async function offrir(tx: Tx, moi: string, d: { compte: string; offre: Offre; duree: Duree; date: string | null; motif: string }): Promise<Offert> {
  const aujourdhui = jourIso(new Date());
  const fin = lireFin(aujourdhui, d.duree, d.date);
  if (!fin) return { etat: "date" };
  const peut = await peutRecevoir(tx, moi, d.compte);
  if (peut !== "oui") return { etat: peut };
  if (!(await offresUtiles(tx, d.compte)).includes(d.offre)) return { etat: "espace" };
  // Un cadeau fini laisse sa place. Celui qui court encore la garde : deux clics n'en donnent qu'un.
  await tx.update(o).set({ closedAt: sql`now()` }).where(and(eq(o.userId, d.compte), eq(o.plan, d.offre), isNull(o.closedAt), lt(o.endsOn, aujourdhui)));
  const [ligne] = await tx.insert(o).values({ userId: d.compte, plan: d.offre, startsOn: aujourdhui, endsOn: fin, reason: d.motif, offeredBy: moi }).onConflictDoNothing().returning({ id: o.id });
  return ligne ? { etat: "offert", id: ligne.id, fin } : { etat: "deja" };
}

/** L'accès s'arrête tout de suite. Le travail de la personne reste. */
export async function retirer(tx: Tx, moi: string, id: string): Promise<{ etat: "retire" | "deja" }> {
  const l = await tx.update(o).set({ withdrawnAt: sql`now()`, withdrawnBy: moi, closedAt: sql`now()` }).where(and(eq(o.id, id), isNull(o.closedAt), gte(o.endsOn, jourIso(new Date())))).returning({ id: o.id });
  return { etat: l.length ? "retire" : "deja" };
}
