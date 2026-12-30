import "server-only";
import { and, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import type { Invite, Membre } from "@/ecrans/admin/AdmEquipe/AdmEquipe";
import type { Role } from "@/ecrans/admin/roles";
import { dateLongue } from "@/i18n/echeance";
import { t, uuidV7, type Tx } from "@/server/db";
import { rolesTries } from "./commun";

// Équipe et droits. Personne ne change ses propres droits, et il reste toujours une personne à l'administration.

const [s, u, i] = [t.staffRoles, t.users, t.invitations];

export async function lireEquipe(tx: Tx, moi: string): Promise<{ membres: Membre[]; invitations: Invite[] }> {
  const l = await tx.select({ id: u.id, nom: u.name, role: s.role, double: u.twoFactorEnabled }).from(s).innerJoin(u, eq(u.id, s.userId)).where(isNull(s.revokedAt)).orderBy(s.createdAt, u.name);
  const par = new Map<string, Membre>();
  for (const x of l) {
    const m = par.get(x.id);
    par.set(x.id, { id: x.id, nom: x.nom, roles: rolesTries([...(m?.roles ?? []), x.role]), double: Boolean(x.double), moi: x.id === moi });
  }
  const invitations = await tx.select({ id: i.id, courriel: i.email, role: i.staffRole, expire: i.expiresAt }).from(i).where(and(eq(i.kind, "equipe"), eq(i.status, "envoyee"), gt(i.expiresAt, sql`now()`))).orderBy(i.createdAt);
  return { membres: [...par.values()], invitations: invitations.map((x) => ({ id: x.id, courriel: x.courriel, role: x.role!, expire: dateLongue(x.expire) })) };
}

/** Un membre actif de l'équipe, autre que soi : la base refuse aussi de changer ses propres droits. */
export const estCollegue = async (tx: Tx, id: string, qui: { userId: string }): Promise<boolean> =>
  id !== qui.userId && (await tx.select({ id: s.id }).from(s).where(and(eq(s.userId, id), isNull(s.revokedAt))).limit(1)).length > 0;
export const estInvitationEquipe = async (tx: Tx, id: string): Promise<boolean> => (await tx.select({ id: i.id }).from(i).where(and(eq(i.id, id), eq(i.kind, "equipe"), eq(i.status, "envoyee")))).length > 0;

const rolesDe = async (tx: Tx, id: string): Promise<Role[]> => rolesTries((await tx.select({ role: s.role }).from(s).where(and(eq(s.userId, id), isNull(s.revokedAt)))).map((x) => x.role));

/**
 * Remplace les rôles d'un collègue. `null` : retire tout accès. Ses sessions se ferment aussitôt.
 * Deux personnes qui se retirent l'une l'autre en même temps : la seconde attend, puis relit ses propres droits.
 */
export async function changerRoles(tx: Tx, moi: string, cible: string, role: Role | null): Promise<{ etat: "fait"; avant: Role[] } | { etat: "dernier" }> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('equipe-droits'))`);
  const [reste] = await tx.select({ id: s.id }).from(s).innerJoin(u, eq(u.id, s.userId)).where(and(eq(s.userId, moi), eq(s.role, "administration"), isNull(s.revokedAt), eq(u.status, "actif")));
  if (!reste) return { etat: "dernier" };
  const avant = await rolesDe(tx, cible);
  await tx.update(s).set({ revokedAt: new Date() }).where(and(eq(s.userId, cible), isNull(s.revokedAt), role ? ne(s.role, role) : undefined));
  if (role) await tx.insert(s).values({ id: uuidV7(), userId: cible, role, grantedBy: moi }).onConflictDoUpdate({ target: [s.userId, s.role], set: { revokedAt: null, grantedBy: moi } });
  await tx.delete(t.sessions).where(eq(t.sessions.userId, cible));
  return { etat: "fait", avant };
}

/** Une nouvelle invitation remplace l'ancienne. `false` : la personne est déjà dans l'équipe. */
export async function inviter(tx: Tx, moi: string, x: { id: string; courriel: string; role: Role; empreinte: string; jours: number }): Promise<boolean> {
  const [deja] = await tx.select({ id: s.id }).from(s).innerJoin(u, eq(u.id, s.userId)).where(and(eq(u.email, x.courriel), isNull(s.revokedAt))).limit(1);
  if (deja) return false;
  await tx.update(i).set({ status: "annulee", invitedBy: moi }).where(and(eq(i.kind, "equipe"), eq(i.email, x.courriel), inArray(i.status, ["envoyee"])));
  await tx.insert(i).values({ id: x.id, kind: "equipe", email: x.courriel, staffRole: x.role, invitedBy: moi, tokenHash: x.empreinte, expiresAt: new Date(Date.now() + x.jours * 86_400_000), lastSentAt: new Date() });
  return true;
}
export const annulerInvitation = (tx: Tx, moi: string, id: string) => tx.update(i).set({ status: "annulee", invitedBy: moi, answeredAt: new Date() }).where(eq(i.id, id));
