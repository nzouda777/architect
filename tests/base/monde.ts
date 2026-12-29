// Un petit monde inventé, écrit par le rôle de migration. Chaque fichier de test crée le sien : aucun ordre à respecter.
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { inject } from "vitest";
import * as t from "@/server/db/schema";
import { uuidV7 } from "@/server/db/uuid";

export async function proprietaire() {
  const client = new Client({ connectionString: inject("adresses").DATABASE_URL_DIRECT });
  await client.connect();
  return { db: drizzle(client, { schema: t }), client, fermer: () => client.end() };
}
export type Proprietaire = Awaited<ReturnType<typeof proprietaire>>;

const JOUR = 86_400_000;
export const dans = (jours: number) => new Date(Date.now() + jours * JOUR);

export async function creerMonde(p: Proprietaire) {
  const { db } = p;
  const marque = uuidV7().slice(-8);
  const id = () => uuidV7();
  const m = {
    marque,
    ecole: id(),
    autreEcole: id(),
    anne: id(), // enseigne à la classe A, et parent de Zoé
    bruno: id(), // enseigne à la classe B, même école
    direction: id(),
    autreDirection: id(),
    parentAna: id(),
    parentBen: id(),
    admin: id(),
    support: id(),
    finance: id(),
    relecture: id(),
    classeA: id(),
    classeB: id(),
    ana: id(), // classe A, partage accepté
    ben: id(), // classe B
    cleo: id(), // classe A, partage refusé
    zoe: id(), // enfant d'Anne, sans classe
    jeu: id(),
    version: id(),
    defi: id(),
    partieClasse: id(),
    partieMaison: id(),
    partieCleo: id(),
    codeA: "",
    modele: `quiz-${marque}`,
    notion: `notion-${marque}`,
    courriel: (nom: string) => `${nom}.${marque}@exemple.ca`,
  };
  // Trois à douze lettres : on dérive un mot unique de la marque.
  m.codeA = `T${[...marque].map((c) => String.fromCharCode(65 + parseInt(c, 16))).join("")}-4827`;

  await db.insert(t.schools).values([
    { id: m.ecole, name: "École d'essai", province: "QC", status: "active" },
    { id: m.autreEcole, name: "Autre école", province: "ON", status: "active" },
  ]);
  const personnes = ["anne", "bruno", "direction", "autreDirection", "parentAna", "parentBen", "admin", "support", "finance", "relecture"] as const;
  await db.insert(t.users).values(personnes.map((n) => ({ id: m[n], name: n, email: m.courriel(n.toLowerCase()), emailVerified: true })));
  await db.insert(t.staffRoles).values([
    { userId: m.admin, role: "administration" },
    { userId: m.support, role: "support" },
    { userId: m.finance, role: "finance" },
    { userId: m.relecture, role: "relecture" },
  ]);
  await db.insert(t.memberships).values([
    { userId: m.anne, schoolId: m.ecole, role: "enseignant" },
    { userId: m.bruno, schoolId: m.ecole, role: "enseignant" },
    { userId: m.direction, schoolId: m.ecole, role: "direction" },
    { userId: m.autreDirection, schoolId: m.autreEcole, role: "direction" },
  ]);
  await db.insert(t.classes).values([
    { id: m.classeA, schoolId: m.ecole, name: "4e A", grade: 4, schoolYear: "2026-2027", createdBy: m.anne },
    { id: m.classeB, schoolId: m.ecole, name: "4e B", grade: 4, schoolYear: "2026-2027", createdBy: m.bruno },
  ]);
  await db.insert(t.classTeachers).values([
    { classId: m.classeA, userId: m.anne },
    { classId: m.classeB, userId: m.bruno },
  ]);
  await db.insert(t.classCodes).values({ classId: m.classeA, code: m.codeA, expiresAt: dans(30) });
  await db.insert(t.students).values([
    { id: m.ana, firstName: "Ana", lastInitial: "K.", grade: 4, schoolId: m.ecole, origin: "classe", createdBy: m.anne, pseudo: `Lynx-${marque}` },
    { id: m.ben, firstName: "Ben", lastInitial: "R.", grade: 4, schoolId: m.ecole, origin: "classe", createdBy: m.bruno, pseudo: `Ours-${marque}` },
    { id: m.cleo, firstName: "Cléo", lastInitial: "T.", grade: 4, schoolId: m.ecole, origin: "classe", createdBy: m.anne },
    { id: m.zoe, firstName: "Zoé", lastInitial: "A.", grade: 2, origin: "famille", createdBy: m.anne },
  ]);
  await db.insert(t.enrollments).values([
    { classId: m.classeA, studentId: m.ana },
    { classId: m.classeA, studentId: m.cleo },
    { classId: m.classeB, studentId: m.ben },
  ]);
  await db.insert(t.guardianships).values([
    { userId: m.parentAna, studentId: m.ana },
    { userId: m.parentBen, studentId: m.ben },
    { userId: m.anne, studentId: m.zoe },
  ]);
  const [v] = await db.insert(t.consentVersions).values({ version: Math.floor(Math.random() * 2_000_000_000), texts: { compte: "a", tournois: "b", partage: "c" }, publishedAt: new Date() }).returning();
  const versionAccord = v!.id;
  const accord = (studentId: string, scope: "compte" | "tournois" | "partage", granted: boolean) => ({ studentId, scope, granted, versionId: versionAccord, signerName: "Parent" });
  await db.insert(t.consents).values([
    ...(["compte", "tournois", "partage"] as const).flatMap((s) => [accord(m.ana, s, true), accord(m.ben, s, true)]),
    accord(m.cleo, "compte", true),
    accord(m.cleo, "partage", false),
    accord(m.zoe, "compte", true),
  ]);

  await db.insert(t.skills).values({ slug: m.notion, name: "Fractions", subject: "mathematique", position: 1 });
  await db.insert(t.gameTemplates).values({ slug: m.modele, name: "Quiz", islandName: "Phare", subjectsLabel: "Toutes", archipelago: 1, position: 1 });
  await db.insert(t.games).values({ id: m.jeu, ownerId: m.anne, templateSlug: m.modele, title: "Les états de l'eau", subject: "sciences", status: "pret" });
  await db.insert(t.gameVersions).values({ id: m.version, gameId: m.jeu, version: 1, validatedBy: m.anne, validatedAt: new Date() });
  await db.insert(t.assignments).values({ id: m.defi, classId: m.classeA, createdBy: m.anne, title: "Trier", gameId: m.jeu, status: "ouvert", opensAt: dans(-1), dueAt: dans(3), maxAttempts: 3 });
  await db.insert(t.assignmentTargets).values([m.ana, m.cleo].map((studentId) => ({ assignmentId: m.defi, classId: m.classeA, studentId })));
  const partie = { gameId: m.jeu, gameVersionId: m.version, maxPoints: 100, itemCount: 10, status: "terminee" as const, startedAt: dans(-0.1), finishedAt: new Date(), points: 50 };
  await db.insert(t.attempts).values([
    { ...partie, id: m.partieClasse, studentId: m.ana, context: "classe", classId: m.classeA },
    { ...partie, id: m.partieMaison, studentId: m.ana, context: "maison" },
    { ...partie, id: m.partieCleo, studentId: m.cleo, context: "classe", classId: m.classeA },
  ]);
  await db.insert(t.attemptEvents).values([m.partieClasse, m.partieMaison].map((attemptId) => ({ attemptId, seq: 1, kind: "reponse" as const, correct: true, points: 10 })));
  const jour = new Date().toISOString().slice(0, 10);
  await db.insert(t.playTime).values([
    { studentId: m.ana, day: jour, classId: m.classeA, activity: "jeu", minutes: 20 },
    { studentId: m.ana, day: jour, classId: null, activity: "jeu", minutes: 35 },
  ]);
  await db.insert(t.skillProgress).values([
    { studentId: m.ana, skillSlug: m.notion, classId: m.classeA, percent: 46 },
    { studentId: m.ana, skillSlug: m.notion, classId: null, percent: 90 },
  ]);
  return m;
}
export type Monde = Awaited<ReturnType<typeof creerMonde>>;
