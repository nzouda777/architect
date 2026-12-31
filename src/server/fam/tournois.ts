import "server-only";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import type { TournoiEnfant } from "@/ecrans/fam/FamTournois/FamTournois";
import { ecrireJour } from "@/i18n/dates-prof";
import type { QuiAdulte } from "@/server/acces/cadre";
import { t, uuidV7, type Tx } from "@/server/db";
import { estMonEnfant } from "./lectures";

// Les tournois d'un enfant, vus par son parent, et la contestation d'un score refusé.

const [x, g, e, n, c] = [t.tournaments, t.leagues, t.tournamentEntries, t.notifications, t.appeals];
/** Promis dans les règles des tournois (site.json). Compté depuis le jour où le parent l'apprend. */
export const JOURS_CONTESTER = 7;
const JOUR = 86_400_000;
export const cleRefus = (inscription: string, destinataire: string) => `refus:${inscription}:${destinataire}`;

/** Avant quand. Tant que l'avis n'est pas parti, le délai n'a pas commencé. */
async function delai(tx: Tx, moi: string, inscription: string): Promise<Date> {
  const [a] = await tx.select({ le: n.createdAt }).from(n).where(and(eq(n.userId, moi), eq(n.dedupeKey, cleRefus(inscription, moi))));
  return new Date((a?.le.getTime() ?? Date.now()) + JOURS_CONTESTER * JOUR);
}
const MONTRES = 10;
export async function lireTournois(tx: Tx, qui: QuiAdulte, enfant: string): Promise<TournoiEnfant[]> {
  const l = await tx.select({ id: e.id, nom: x.name, pseudo: e.pseudo, controle: e.checkStatus, fin: x.endsAt, etat: x.status }).from(e).innerJoin(g, eq(g.id, e.leagueId)).innerJoin(x, eq(x.id, g.tournamentId)).where(eq(e.studentId, enfant)).orderBy(desc(x.endsAt)).limit(MONTRES);
  const demandes = l.length ? await tx.select({ inscription: c.entryId, etat: c.status }).from(c).where(and(eq(c.openedBy, qui.userId), inArray(c.entryId, l.map((y) => y.id)))).orderBy(desc(c.createdAt)) : [];
  const r: TournoiEnfant[] = [];
  for (const y of l) {
    const demande = demandes.find((d) => d.inscription === y.id)?.etat ?? null;
    const avant = y.controle === "refuse" ? await delai(tx, qui.userId, y.id) : null;
    r.push({ id: y.id, nom: y.nom, pseudo: y.pseudo, fini: y.etat === "termine", refuse: y.controle === "refuse", demande, contester: avant && !demande && avant > new Date() ? ecrireJour(avant) : null });
  }
  return r;
}
/** Pour l'accueil : un score refusé qu'on peut encore contester. */
export async function refusRecent(tx: Tx, moi: string, enfants: readonly { id: string; prenom: string }[]): Promise<{ id: string; prenom: string } | null> {
  if (!enfants.length) return null;
  const [r] = await tx
    .select({ eleve: e.studentId })
    .from(n)
    .innerJoin(e, and(eq(e.checkStatus, "refuse"), eq(n.dedupeKey, sql`'refus:' || ${e.id} || ':' || ${moi}::text`)))
    .where(and(eq(n.userId, moi), gt(n.createdAt, new Date(Date.now() - JOURS_CONTESTER * JOUR))))
    .orderBy(desc(n.createdAt))
    .limit(1);
  return enfants.find((y) => y.id === r?.eleve) ?? null;
}

/** La base ne montre au parent que les inscriptions de ses enfants. */
export async function monInscriptionRefusee(tx: Tx, id: string): Promise<boolean> {
  return (await tx.select({ id: e.id }).from(e).where(and(eq(e.id, id), eq(e.checkStatus, "refuse")))).length > 0;
}
export async function contester(tx: Tx, qui: QuiAdulte, inscription: string, motif: string): Promise<{ etat: "envoyee" | "deja" | "tard" }> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`contester:${inscription}:${qui.userId}`}, 0))`);
  const [y] = await tx.select({ eleve: e.studentId }).from(e).where(eq(e.id, inscription));
  // La maîtresse d'une classe voit aussi des inscriptions : seul un parent conteste.
  if (!y || !(await estMonEnfant(tx, y.eleve, qui))) return { etat: "tard" };
  if ((await tx.select({ id: c.id }).from(c).where(and(eq(c.entryId, inscription), eq(c.openedBy, qui.userId))).limit(1)).length) return { etat: "deja" };
  if ((await delai(tx, qui.userId, inscription)) <= new Date()) return { etat: "tard" };
  await tx.insert(c).values({ id: uuidV7(), entryId: inscription, openedBy: qui.userId, reason: motif });
  // Aucun écran de l'équipe ne montre encore `appeals` : une demande à l'assistance évite qu'elle reste sans réponse.
  const ticket = uuidV7();
  await tx.insert(t.supportTickets).values({ id: ticket, userId: qui.userId, contactName: qui.nom, contactEmail: qui.courriel, contactRole: "parent", subject: "Contestation d'un score de tournoi", source: "compte" });
  await tx.insert(t.supportMessages).values({ ticketId: ticket, authorId: qui.userId, fromStaff: false, body: motif });
  return { etat: "envoyee" };
}
