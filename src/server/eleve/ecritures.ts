import "server-only";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { ROUTES, route } from "@/routes";
import { t, uuidV7, type Tx } from "@/server/db";
import { lireClasses, type Qui } from "./commun";
import { monDefi, monTravail, VERSIONS_MAX } from "./lectures";

/** Entre dans une classe avec son code. La base vérifie le code, sa date et l'élève. */
export async function entrerDansUneClasse(tx: Tx, eleveId: string, code: string): Promise<boolean> {
  const r = await tx.execute<{ classe: string | null }>(sql`select app.rejoindre_classe(${code}, ${eleveId}::uuid) as classe`);
  return Boolean(r.rows[0]?.classe);
}

/** Une nouvelle version d'un texte déjà lu par l'enseignant. L'ancienne et sa réponse restent. */
export async function ameliorer(tx: Tx, qui: Qui, id: string, texte: string): Promise<{ etat: "envoye"; id: string } | { etat: "pareil" | "deja" }> {
  const s = t.submissions;
  const [x] = await tx.select({ defi: s.assignmentId, classe: s.classId }).from(s).where(and(eq(s.id, id), eq(s.studentId, qui.eleveId)));
  if (!x || !(await lireClasses(tx)).some((c) => c.id === x.classe)) return { etat: "deja" };
  const [derniere] = await tx
    .select({ id: s.id, version: s.version, texte: s.body, repondu: t.feedback.sentAt })
    .from(s)
    .leftJoin(t.feedback, and(eq(t.feedback.submissionId, s.id), isNotNull(t.feedback.sentAt)))
    .where(and(eq(s.assignmentId, x.defi), eq(s.studentId, qui.eleveId)))
    .orderBy(desc(s.version))
    .limit(1);
  if (!derniere || derniere.id !== id || !derniere.repondu || derniere.version >= VERSIONS_MAX) return { etat: "deja" };
  if (derniere.texte.trim() === texte) return { etat: "pareil" };
  const neuf = uuidV7();
  // Deux onglets : la base n'accepte qu'une version de ce numéro.
  const r = await tx.insert(s).values({ id: neuf, assignmentId: x.defi, classId: x.classe, studentId: qui.eleveId, version: derniere.version + 1, body: texte }).onConflictDoNothing().returning({ id: s.id });
  return r.length ? { etat: "envoye", id: neuf } : { etat: "deja" };
}

const SANS_OBJET = ["ElvProfil", "ElvTournoi", "ElvFinale", "ElvTitre", "ElvClasses", "ElvMaison"] as const satisfies readonly (keyof typeof ROUTES)[];
/** Marque la nouvelle comme lue et dit où aller. Un défi retiré depuis mène à la liste, pas à une page absente. */
export async function ouNouvelle(tx: Tx, qui: Qui, id: string): Promise<string> {
  const n = t.notifications;
  const [x] = await tx.select({ ecran: n.screen, cible: n.targetId, lue: n.readAt }).from(n).where(and(eq(n.id, id), eq(n.studentId, qui.eleveId)));
  if (x && !x.lue) await tx.update(n).set({ readAt: new Date() }).where(and(eq(n.id, id), eq(n.studentId, qui.eleveId)));
  if (x?.ecran === "ElvDefi" && x.cible && (await monDefi(tx, x.cible, qui))) return route("ElvDefi", { id: x.cible });
  if (x?.ecran === "ElvRendu" && x.cible && (await monTravail(tx, x.cible, qui))) return route("ElvRendu", { id: x.cible });
  const simple = SANS_OBJET.find((e) => e === x?.ecran);
  return route(simple ?? "ElvClasses");
}
