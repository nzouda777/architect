import "server-only";
import { randomInt } from "node:crypto";
import { and, count, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { jourIso } from "@/i18n/dates-prof";
import { t, uuidV7, type Tx } from "@/server/db";
import type { Qui } from "./commun";

/** D'août à juillet : « 2026-2027 ». */
export function anneeScolaire(d: Date): string {
  const [a, m] = jourIso(d).split("-").map(Number) as [number, number];
  const debut = m >= 8 ? a : a - 1;
  return `${debut}-${debut + 1}`;
}

/** École où la personne travaille en ce moment. */
async function monEcole(tx: Tx, qui: Qui): Promise<string | null> {
  const l = await tx
    .select({ id: t.memberships.schoolId })
    .from(t.memberships)
    .where(and(eq(t.memberships.userId, qui.userId), eq(t.memberships.status, "actif"), eq(t.memberships.role, "enseignant")))
    .orderBy(desc(t.memberships.createdAt))
    .limit(1);
  return l[0]?.id ?? null;
}

/** Plusieurs classes : licence d'école en cours, ou abonnement Pro. Sinon, l'offre gratuite en permet une. */
async function plusieursClasses(tx: Tx, qui: Qui, ecole: string | null): Promise<boolean> {
  const jour = jourIso(new Date());
  if (ecole) {
    const [l] = await tx.select({ n: count() }).from(t.licences).where(and(eq(t.licences.schoolId, ecole), eq(t.licences.status, "active"), sql`${t.licences.startsOn} <= ${jour} and ${t.licences.endsOn} >= ${jour}`));
    if (l?.n) return true;
  }
  const [s] = await tx
    .select({ n: count() })
    .from(t.subscriptions)
    .innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.subscriptions.customerId))
    .where(and(eq(t.billingCustomers.userId, qui.userId), eq(t.subscriptions.plan, "pro"), isNull(t.subscriptions.endedAt), or(eq(t.subscriptions.status, "actif"), gt(t.subscriptions.graceUntil, new Date()))));
  return Boolean(s?.n);
}

const MOTS = ["ORIGNAL", "CASTOR", "SAPIN", "ERABLE", "RIVIERE", "HIBOU", "RENARD", "BOULEAU", "HURON", "PHARE", "CARIBOU", "LOUTRE", "GLACIER", "CANOT", "HERON", "MELEZE"] as const;

export const codeAuHasard = (): string => `${MOTS[randomInt(MOTS.length)]}-${String(randomInt(10_000)).padStart(4, "0")}`;
/** Un code vaut jusqu'à la fin de l'année scolaire. */
export const finDesCodes = (): Date => new Date(`${anneeScolaire(new Date()).slice(5)}-07-31T23:00:00Z`);

/** Un code neuf ferme l'ancien. Il vaut jusqu'à la fin de l'année scolaire. */
export async function nouveauCode(tx: Tx, classe: string): Promise<string> {
  await tx.update(t.classCodes).set({ revokedAt: new Date() }).where(and(eq(t.classCodes.classId, classe), isNull(t.classCodes.revokedAt)));
  const fin = finDesCodes();
  for (let essai = 0; essai < 8; essai++) {
    const code = codeAuHasard();
    const l = await tx.insert(t.classCodes).values({ classId: classe, code, expiresAt: fin }).onConflictDoNothing({ target: t.classCodes.code }).returning({ id: t.classCodes.id });
    if (l.length) return code;
  }
  throw new Error("Aucun code libre");
}
export async function codeActuel(tx: Tx, classe: string): Promise<string | null> {
  const l = await tx.select({ code: t.classCodes.code }).from(t.classCodes).where(and(eq(t.classCodes.classId, classe), isNull(t.classCodes.revokedAt), sql`${t.classCodes.expiresAt} > now()`)).orderBy(desc(t.classCodes.createdAt)).limit(1);
  return l[0]?.code ?? null;
}

export interface NouvelleClasse {
  nom: string;
  annee: number | null;
  matieres: string[];
  programme: "QC" | "ON" | "NB" | "autre";
}
export async function ajouterClasse(tx: Tx, qui: Qui, c: NouvelleClasse): Promise<{ etat: "creee"; id: string } | { etat: "limite" }> {
  // Deux demandes en même temps ne passent pas toutes les deux sous la limite.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`classe:${qui.userId}`}, 0))`);
  const ecole = await monEcole(tx, qui);
  const [n] = await tx.select({ n: count() }).from(t.classes).innerJoin(t.classTeachers, and(eq(t.classTeachers.classId, t.classes.id), eq(t.classTeachers.userId, qui.userId))).where(isNull(t.classes.archivedAt));
  if ((n?.n ?? 0) >= 1 && !(await plusieursClasses(tx, qui, ecole))) return { etat: "limite" };
  const id = uuidV7();
  await tx.insert(t.classes).values({ id, schoolId: ecole, name: c.nom, grade: c.annee, subjects: c.matieres, program: c.programme, schoolYear: anneeScolaire(new Date()), createdBy: qui.userId });
  await tx.insert(t.classTeachers).values({ classId: id, userId: qui.userId });
  await nouveauCode(tx, id);
  return { etat: "creee", id };
}

/** « À renforcer : fractions » : les élèves sous 50 % aujourd'hui. Refaire le groupe le met à jour. */
export async function grouper(tx: Tx, classe: string, notion: string): Promise<{ groupe: string; eleves: number } | null> {
  const [n] = await tx.select({ nom: t.skills.name }).from(t.skills).where(eq(t.skills.slug, notion));
  if (!n) return null;
  const eleves = await elevesSousMoitie(tx, classe, notion);
  if (!eleves.length) return null;
  const nom = `À renforcer : ${n.nom.toLowerCase()}`;
  await tx.insert(t.classGroups).values({ classId: classe, name: nom }).onConflictDoNothing({ target: [t.classGroups.classId, t.classGroups.name] });
  const [g] = await tx.select({ id: t.classGroups.id }).from(t.classGroups).where(and(eq(t.classGroups.classId, classe), eq(t.classGroups.name, nom)));
  if (!g) return null;
  await tx.delete(t.classGroupMembers).where(eq(t.classGroupMembers.groupId, g.id));
  await tx.insert(t.classGroupMembers).values(eleves.map((studentId) => ({ groupId: g.id, classId: classe, studentId })));
  return { groupe: g.id, eleves: eleves.length };
}

export async function elevesSousMoitie(tx: Tx, classe: string, notion: string, parmi?: readonly string[]): Promise<string[]> {
  const l = await tx
    .select({ id: t.skillProgress.studentId })
    .from(t.skillProgress)
    .innerJoin(t.enrollments, and(eq(t.enrollments.classId, classe), eq(t.enrollments.studentId, t.skillProgress.studentId), isNull(t.enrollments.leftAt)))
    .where(and(eq(t.skillProgress.classId, classe), eq(t.skillProgress.skillSlug, notion), sql`${t.skillProgress.percent} < 50`, parmi ? inArray(t.skillProgress.studentId, [...parmi]) : undefined));
  return l.map((x) => x.id);
}
