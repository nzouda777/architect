import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { personnageEleve } from "@/ecrans/eleve/avatar";
import { REGLAGES, type Reglages } from "@/ecrans/eleve/reglages";
import { messages } from "@/messages";
import type { Eleve as Session } from "@/server/acces/identite";
import { t, type Tx } from "@/server/db";
import type { Personnage } from "@/ui";
import { lireBriques } from "./niveau";

// Lectures communes de l'espace élève. À appeler sous l'identité de l'élève : la base ne lui montre que ses lignes.
// Chaque requête nomme quand même l'élève, pour rester juste le jour où une règle changerait.

export type Qui = Pick<Session, "eleveId">;
export const texteEleve = createTranslator({ locale: "fr-CA", messages, namespace: "eleve" });

/** Le bandeau de chaque écran. */
export async function lireEleve(tx: Tx, { eleveId }: Qui): Promise<{ prenom: string; niveau: number; personnage: Personnage }> {
  const [e] = await tx.select({ prenom: t.students.firstName, avatar: t.students.avatar }).from(t.students).where(eq(t.students.id, eleveId));
  if (!e) throw new Error("Élève introuvable après le contrôle");
  const { niveau } = await lireBriques(tx, eleveId);
  return { prenom: e.prenom, niveau, personnage: personnageEleve(eleveId, e.avatar) };
}

export async function lireReglagesEleve(tx: Tx, { eleveId }: Qui): Promise<{ reglages: Reglages; version: number }> {
  const s = t.studentSettings;
  const [r] = await tx.select().from(s).where(eq(s.studentId, eleveId));
  if (!r) return { reglages: REGLAGES, version: 0 };
  return { reglages: { voix: r.readAloud, lettres: r.easyLetters, contraste: r.highContrast, calme: r.lessMotion, temps: r.extraTime, sons: r.sounds, taille: r.textSize }, version: r.updatedAt.getTime() };
}

export interface ClasseEleve {
  id: string;
  nom: string;
  /** « Mme Gagnon ». */
  de: string | null;
  eleves: number;
}
export async function lireClasses(tx: Tx): Promise<ClasseEleve[]> {
  const r = await tx.execute<{ id: string; nom: string; enseignant: string | null; eleves: string }>(sql`select id, nom, enseignant, eleves from app.classes_de_l_eleve() order by nom, id`);
  return r.rows.map((c) => ({ id: c.id, nom: c.nom, de: c.enseignant?.trim() || null, eleves: Number(c.eleves) }));
}

/** Les défis donnés à cet élève dans ses classes d'aujourd'hui. */
export const mesDefis = (tx: Tx, { eleveId }: Qui, classes: readonly ClasseEleve[]) =>
  classes.length
    ? tx
        .select({ id: t.assignments.id, genre: t.assignments.kind, titre: t.assignments.title, classe: t.assignments.classId, status: t.assignments.status, opensAt: t.assignments.opensAt, dueAt: t.assignments.dueAt, lecon: t.assignments.lessonId, fait: t.assignmentTargets.completedAt })
        .from(t.assignmentTargets)
        .innerJoin(t.assignments, and(eq(t.assignments.id, t.assignmentTargets.assignmentId), isNull(t.assignments.deletedAt)))
        .where(and(eq(t.assignmentTargets.studentId, eleveId), inArray(t.assignments.classId, classes.map((c) => c.id))))
        .orderBy(sql`${t.assignments.dueAt} asc nulls last`, t.assignments.title, t.assignments.id)
    : Promise.resolve([]);
