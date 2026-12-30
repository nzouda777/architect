import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Avis, Travail } from "@/ecrans/prof-a/PrfCorrection/PrfCorrection";
import { jourMois } from "@/i18n/dates-prof";
import { t, type Tx } from "@/server/db";
import { nomEleve, travauxEnAttente, type Qui } from "./commun";
import { prevenir } from "./defis";

export async function travail(tx: Tx, qui: Qui, id: string): Promise<Travail | null> {
  const [w] = await tx
    .select({ id: t.submissions.id, texte: t.submissions.body, status: t.submissions.status, defi: t.submissions.assignmentId, titre: t.assignments.title, consigne: t.assignments.instructions, prenom: t.students.firstName, initiale: t.students.lastInitial, idees: t.feedback.ideas, phrases: t.feedback.sentences, mot: t.feedback.message, envoyeLe: t.feedback.sentAt })
    .from(t.submissions)
    .innerJoin(t.assignments, eq(t.assignments.id, t.submissions.assignmentId))
    .innerJoin(t.students, eq(t.students.id, t.submissions.studentId))
    .leftJoin(t.feedback, eq(t.feedback.submissionId, t.submissions.id))
    .where(eq(t.submissions.id, id));
  if (!w) return null;
  const attente = await travauxEnAttente(tx, qui, w.defi);
  const n = attente.findIndex((x) => x.id === id);
  // L'avis de l'IA n'est lu que s'il est prêt en base. Il s'affiche à l'enseignant, jamais à l'élève.
  const [ia] = await tx.select({ avis: sql<string | null>`${t.aiJobs.result} ->> 'avis'` }).from(t.aiJobs).where(and(eq(t.aiJobs.submissionId, id), eq(t.aiJobs.userId, qui.userId), eq(t.aiJobs.kind, "avis_correction"), eq(t.aiJobs.status, "pret"))).orderBy(sql`${t.aiJobs.createdAt} desc`).limit(1);
  return {
    id: w.id,
    titre: w.titre,
    eleve: { nom: nomEleve(w), prenom: w.prenom },
    place: w.status === "rendu" && n >= 0 ? { n: n + 1, total: attente.length } : null,
    texte: w.texte,
    consigne: w.consigne ?? "",
    suggestion: w.status === "rendu" ? (ia?.avis ?? null) : null,
    depart: { idees: w.idees ?? "", phrases: w.phrases ?? "", mot: w.mot ?? "" },
    envoyeLe: w.status === "rendu" ? null : jourMois(w.envoyeLe ?? new Date()),
    suivant: attente.find((x) => x.id !== id)?.id ?? null,
  };
}

/** Rend le travail suivant du même défi. Un travail déjà corrigé, dans un autre onglet par exemple, ne change plus. */
export async function repondre(tx: Tx, qui: Qui, id: string, r: { idees: Avis | null; phrases: Avis | null; mot: string; reprendre: boolean }): Promise<{ suivant: string | null; fait: boolean }> {
  const [w] = await tx
    .update(t.submissions)
    .set({ status: r.reprendre ? "a_reprendre" : "corrige" })
    .where(and(eq(t.submissions.id, id), eq(t.submissions.status, "rendu")))
    .returning({ defi: t.submissions.assignmentId, eleve: t.submissions.studentId });
  if (!w) return { suivant: null, fait: false };
  const set = { authorId: qui.userId, ideas: r.idees, sentences: r.phrases, message: r.mot, sentAt: new Date() };
  await tx.insert(t.feedback).values({ submissionId: id, ...set }).onConflictDoUpdate({ target: t.feedback.submissionId, set });
  // Le défi redevient à faire pour cet élève : il réécrit son texte.
  if (r.reprendre) await tx.update(t.assignmentTargets).set({ completedAt: null }).where(and(eq(t.assignmentTargets.assignmentId, w.defi), eq(t.assignmentTargets.studentId, w.eleve)));
  const [a] = await tx.select({ titre: t.assignments.title }).from(t.assignments).where(and(eq(t.assignments.id, w.defi), isNull(t.assignments.deletedAt)));
  if (a) await prevenir(tx, [w.eleve], { cle: r.reprendre ? "aReprendre" : "corrige", titre: a.titre, genre: "correction", ecran: "ElvRendu", cible: id, dedupe: `correction:${id}` });
  return { suivant: (await travauxEnAttente(tx, qui, w.defi))[0]?.id ?? null, fait: true };
}
