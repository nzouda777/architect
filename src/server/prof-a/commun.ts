import "server-only";
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Notion, Prof } from "@/ecrans/prof-a/commun";
import { initiales } from "@/i18n/initiales";
import type { QuiAdulte } from "@/server/acces/cadre";
import { t, type Tx } from "@/server/db";

// Lectures communes aux écrans « Enseignant : classes, défis, suivi ».
// La base refait le contrôle ligne par ligne ; les filtres d'ici disent en plus ce qu'on veut voir.

export type Qui = Pick<QuiAdulte, "userId" | "nom">;
export interface MaClasse {
  id: string;
  nom: string;
  annee: number | null;
  ecole: string | null;
  eleves: number;
}

/** Mes classes ouvertes : les classes d'abord, puis les petits groupes. */
export async function mesClasses(tx: Tx, qui: Pick<Qui, "userId">): Promise<MaClasse[]> {
  return tx
    .select({ id: t.classes.id, nom: t.classes.name, annee: t.classes.grade, ecole: t.classes.schoolId, eleves: count(t.students.id) })
    .from(t.classes)
    .innerJoin(t.classTeachers, and(eq(t.classTeachers.classId, t.classes.id), eq(t.classTeachers.userId, qui.userId)))
    .leftJoin(t.enrollments, and(eq(t.enrollments.classId, t.classes.id), isNull(t.enrollments.leftAt)))
    .leftJoin(t.students, eq(t.students.id, t.enrollments.studentId))
    .where(isNull(t.classes.archivedAt))
    .groupBy(t.classes.id)
    .orderBy(asc(t.classes.kind), asc(t.classes.createdAt), asc(t.classes.name));
}

export const enseigne = async (tx: Tx, id: string, qui: Pick<Qui, "userId">): Promise<boolean> => (await tx.select({ id: t.classTeachers.id }).from(t.classTeachers).where(and(eq(t.classTeachers.classId, id), eq(t.classTeachers.userId, qui.userId))).limit(1)).length > 0;

/**
 * « "games"."id" » en entier. Drizzle écrit seulement « "id" » dans une sélection sur une seule table :
 * dans une sous-requête, Postgres y lirait la colonne de la table intérieure, sans erreur.
 */
export const complet = (c: PgColumn) => sql`${c.table}.${sql.identifier(c.name)}`;

const mesClassesSql = (qui: Pick<Qui, "userId">) => sql`(select ct.class_id from ${t.classTeachers} ct where ct.user_id = ${qui.userId})`;

/** Élève présent dans une de mes classes. */
export const suitEleve = async (tx: Tx, id: string, qui: Pick<Qui, "userId">): Promise<boolean> =>
  (await tx.select({ id: t.enrollments.id }).from(t.enrollments).where(and(eq(t.enrollments.studentId, id), isNull(t.enrollments.leftAt), sql`${t.enrollments.classId} in ${mesClassesSql(qui)}`)).limit(1)).length > 0;

/** Défi d'une de mes classes. `efface` : aussi ceux qu'on vient de supprimer. */
export const monDefi = async (tx: Tx, id: string, qui: Pick<Qui, "userId">, efface = false): Promise<boolean> =>
  (await tx.select({ id: t.assignments.id }).from(t.assignments).where(and(eq(t.assignments.id, id), efface ? undefined : isNull(t.assignments.deletedAt), sql`${t.assignments.classId} in ${mesClassesSql(qui)}`)).limit(1)).length > 0;

export const monTravail = async (tx: Tx, id: string, qui: Pick<Qui, "userId">): Promise<boolean> =>
  (await tx.select({ id: t.submissions.id }).from(t.submissions).where(and(eq(t.submissions.id, id), sql`${t.submissions.classId} in ${mesClassesSql(qui)}`)).limit(1)).length > 0;

export const prof = (qui: Qui, classes: readonly MaClasse[], classe?: string): Prof => ({ utilisateur: { nom: qui.nom, initiales: initiales(qui.nom) }, classe: classe ?? classes[0]?.id });
export const courte = (c: MaClasse) => ({ id: c.id, nom: c.nom });
/** La classe demandée si elle est à moi, sinon la première. */
export const choisir = (classes: readonly MaClasse[], voulue: string | undefined): MaClasse | undefined => classes.find((c) => c.id === voulue) ?? classes[0];

export const nomEleve = (e: { prenom: string; initiale: string }): string => `${e.prenom} ${e.initiale}`.trim();
export interface EleveClasse {
  id: string;
  prenom: string;
  initiale: string;
  nom: string;
  annee: number;
  /** Le parent accepte de partager les progrès. */
  partage: boolean;
}
/** Dernière réponse du parent pour une portée. */
export const accordActuel = (portee: "compte" | "tournois" | "partage") => sql<boolean | null>`(select c.granted from ${t.consents} c where c.student_id = ${complet(t.students.id)} and c.scope = ${portee} order by c.signed_at desc, c.id desc limit 1)`;

export async function elevesDe(tx: Tx, classe: string): Promise<EleveClasse[]> {
  const l = await tx
    .select({ id: t.students.id, prenom: t.students.firstName, initiale: t.students.lastInitial, annee: t.students.grade, partage: accordActuel("partage") })
    .from(t.students)
    .innerJoin(t.enrollments, and(eq(t.enrollments.studentId, t.students.id), eq(t.enrollments.classId, classe), isNull(t.enrollments.leftAt)));
  return l.map((e) => ({ ...e, partage: e.partage === true, nom: nomEleve(e) })).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

export const notions = async (tx: Tx): Promise<Notion[]> => tx.select({ slug: t.skills.slug, nom: t.skills.name }).from(t.skills).orderBy(asc(t.skills.position));

export interface Blocage {
  classe: string;
  notion: Notion;
  eleves: string[];
}
/** Par classe, la notion où le plus d'élèves sont sous 50 %. */
export async function blocages(tx: Tx, classes: readonly string[]): Promise<Blocage[]> {
  if (!classes.length) return [];
  const l = await tx
    .select({ classe: t.skillProgress.classId, slug: t.skillProgress.skillSlug, nom: t.skills.name, position: t.skills.position, eleve: t.skillProgress.studentId })
    .from(t.skillProgress)
    .innerJoin(t.skills, eq(t.skills.slug, t.skillProgress.skillSlug))
    .innerJoin(t.enrollments, and(eq(t.enrollments.classId, t.skillProgress.classId), eq(t.enrollments.studentId, t.skillProgress.studentId), isNull(t.enrollments.leftAt)))
    .where(and(inArray(t.skillProgress.classId, [...classes]), sql`${t.skillProgress.percent} < 50`))
    .orderBy(asc(t.skills.position));
  const par = new Map<string, Blocage>();
  for (const x of l) {
    if (!x.classe) continue;
    const cle = `${x.classe}:${x.slug}`;
    const b = par.get(cle) ?? { classe: x.classe, notion: { slug: x.slug, nom: x.nom }, eleves: [] };
    b.eleves.push(x.eleve);
    par.set(cle, b);
  }
  return classes.flatMap((c) => [...par.values()].filter((b) => b.classe === c).sort((a, b) => b.eleves.length - a.eleves.length)[0] ?? []);
}

export type EtatDefi = "brouillon" | "programme" | "ouvert" | "termine";
/** L'état vrai à cet instant : la tâche planifiée peut avoir quelques minutes de retard. */
export function etatReel(a: { status: EtatDefi; opensAt: Date | null; dueAt: Date | null }, maintenant: Date): EtatDefi {
  if (a.status === "brouillon" || a.status === "termine") return a.status;
  if (a.dueAt && a.dueAt <= maintenant) return "termine";
  return a.opensAt && a.opensAt > maintenant ? "programme" : "ouvert";
}

/** Avancement de plusieurs défis, élèves partis exclus. */
export async function avancements(tx: Tx, defis: readonly string[]): Promise<Map<string, { faits: number; total: number }>> {
  if (!defis.length) return new Map();
  const l = await tx
    .select({ id: t.assignmentTargets.assignmentId, faits: count(t.assignmentTargets.completedAt), total: count() })
    .from(t.assignmentTargets)
    .innerJoin(t.enrollments, and(eq(t.enrollments.classId, t.assignmentTargets.classId), eq(t.enrollments.studentId, t.assignmentTargets.studentId), isNull(t.enrollments.leftAt)))
    .where(inArray(t.assignmentTargets.assignmentId, [...defis]))
    .groupBy(t.assignmentTargets.assignmentId);
  return new Map(l.map((x) => [x.id, { faits: x.faits, total: x.total }]));
}

/** Travaux d'élèves qui attendent une lecture, du plus ancien au plus récent. */
export const travauxEnAttente = (tx: Tx, qui: Pick<Qui, "userId">, defi?: string) =>
  tx
    .select({ id: t.submissions.id, defi: t.submissions.assignmentId, titre: t.assignments.title })
    .from(t.submissions)
    .innerJoin(t.assignments, and(eq(t.assignments.id, t.submissions.assignmentId), isNull(t.assignments.deletedAt)))
    .innerJoin(t.enrollments, and(eq(t.enrollments.classId, t.submissions.classId), eq(t.enrollments.studentId, t.submissions.studentId), isNull(t.enrollments.leftAt)))
    .where(and(eq(t.submissions.status, "rendu"), defi ? eq(t.submissions.assignmentId, defi) : undefined, sql`${t.submissions.classId} in ${mesClassesSql(qui)}`))
    .orderBy(asc(t.submissions.submittedAt), asc(t.submissions.id));

/** Un identifiant venu de l'adresse. Autre chose qu'un UUID ne va jamais jusqu'à la base. */
export const unId = (v: string | undefined): string | undefined => z.uuid().safeParse(v).data;
