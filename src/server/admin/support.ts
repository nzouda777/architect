import "server-only";
import { and, asc, count, desc, eq, ne, sql } from "drizzle-orm";
import type { DonneesSupport } from "@/ecrans/admin/AdmSupport/AdmSupport";
import { momentMessage } from "@/i18n/echeance";
import { route } from "@/routes";
import type { Adulte } from "@/server/acces/identite";
import { avecEquipe, t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { nomsDe, texte } from "./commun";

// Les demandes d'aide. Le texte d'une demande et le courriel de la personne restent dans la base : ni adresse, ni journal.

const d = t.supportTickets;
const DEMANDES_MAX = 50;
const l = (cle: string, v?: Record<string, string | number>) => texte(`AdmSupport.${cle}` as never, v as never) as string;
const client = (nom: string, role: string) => (role === "autre" ? nom : l(`roles.${role}`, { nom }));

/** `voulue` absente ou inconnue : la première de la liste. */
export async function lireSupport(tx: Tx, voulue: string | undefined, closes: boolean): Promise<DonneesSupport> {
  const ici = maintenant();
  const [n] = await tx.select({ n: count() }).from(d).where(ne(d.status, "clos"));
  const colonnes = { id: d.id, sujet: d.subject, nom: d.contactName, role: d.contactRole, priorite: d.priority, etat: d.status, note: d.internalNote, compte: d.userId };
  const demandes = await tx
    .select(colonnes)
    .from(d)
    .where(closes ? eq(d.status, "clos") : ne(d.status, "clos"))
    .orderBy(...(closes ? [desc(d.closedAt), desc(d.id)] : [sql`${d.priority} = 'urgente' desc`, sql`${d.status} = 'nouveau' desc`, asc(d.createdAt), asc(d.id)]))
    .limit(DEMANDES_MAX);
  const choisie = voulue ? (demandes.find((x) => x.id === voulue) ?? (await tx.select(colonnes).from(d).where(eq(d.id, voulue)))[0]) : undefined;
  const x = choisie ?? demandes[0];
  const m = t.supportMessages;
  const messages = x ? await tx.select({ id: m.id, equipe: m.fromStaff, auteur: m.authorId, texte: m.body, le: m.createdAt }).from(m).where(eq(m.ticketId, x.id)).orderBy(asc(m.createdAt), asc(m.id)).limit(200) : [];
  const noms = await nomsDe(tx, messages.filter((y) => y.equipe).map((y) => y.auteur));
  return {
    ouvertes: n?.n ?? 0,
    closes,
    demandes: demandes.map((y) => ({ id: y.id, sujet: y.sujet, client: client(y.nom, y.role), etat: y.etat !== "clos" && y.priorite === "urgente" ? "urgent" : y.etat })),
    choisie: x
      ? {
          id: x.id,
          sujet: x.sujet,
          close: x.etat === "clos",
          note: x.note,
          fiche: x.compte ? route("AdmFiche", { id: x.compte }) : null,
          messages: messages.map((y) => ({ id: y.id, equipe: y.equipe, texte: y.texte, quand: [y.equipe ? (y.auteur && noms.get(y.auteur)) || l("equipe") : null, momentMessage(y.le, ici)].filter(Boolean).join(", ") })),
        }
      : null,
  };
}

export async function repondre(tx: Tx, qui: Adulte, demande: string, corps: string) {
  // Le verrou empêche de répondre à une demande que quelqu'un vient de clore.
  const [x] = await tx.select({ etat: d.status, assignee: d.assignedTo, contact: d.contactEmail, compte: d.userId }).from(d).where(eq(d.id, demande)).for("update");
  if (!x || x.etat === "clos") return { etat: "close" as const };
  const [m] = await tx.insert(t.supportMessages).values({ ticketId: demande, fromStaff: true, authorId: qui.userId, body: corps }).returning({ id: t.supportMessages.id });
  await tx.update(d).set({ status: "en_cours", assignedTo: x.assignee ?? qui.userId, updatedAt: new Date() }).where(eq(d.id, demande));
  // L'adresse d'aujourd'hui, si la personne a un compte et l'a changée depuis.
  const [compte] = x.compte ? await tx.select({ courriel: t.users.email }).from(t.users).where(eq(t.users.id, x.compte)) : [];
  return { etat: "repondu" as const, message: m!.id, courriel: compte?.courriel ?? x.contact, avant: x.etat };
}
/** Le courriel n'est pas parti : l'équipe le voit sur la demande. */
export const noterEchec = (qui: Adulte, demande: string) =>
  avecEquipe({ userId: qui.userId }, (tx) => tx.update(d).set({ internalNote: sql`concat_ws(' ', ${d.internalNote}, ${l("echec")}::text)` }).where(eq(d.id, demande)));

export async function changerDemande(tx: Tx, demande: string, vers: "clos" | "en_cours") {
  const r = await tx
    .update(d)
    .set({ status: vers, closedAt: vers === "clos" ? new Date() : null, updatedAt: new Date() })
    .where(and(eq(d.id, demande), vers === "clos" ? ne(d.status, "clos") : eq(d.status, "clos")))
    .returning({ id: d.id });
  return { etat: r.length ? ("fait" as const) : ("deja" as const), vers };
}
