import "server-only";
import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Estimation, Question, Tableau } from "@/ecrans/prof-a/PrfDirect/PrfDirect";
import { t, uuidV7, type Tx } from "@/server/db";
import { modeleActif } from "@/server/modeles";
import { reponseLue } from "@/server/reponses";
import { monDefi, type Qui } from "./commun";

// Le jeu au tableau : aucun appareil, aucun nom d'élève. On garde seulement l'estimation de l'enseignant.

interface Partie {
  /** Partie commencée. Absente : elle naît à la première réponse comptée. */
  session: { id: string; question: number; estimations: Record<string, Estimation> } | null;
  jeu: string;
  defi: { id: string; classe: string } | null;
}
const COLONNES = { id: t.boardSessions.id, jeu: t.boardSessions.gameId, defi: t.boardSessions.assignmentId, classe: t.boardSessions.classId, question: t.boardSessions.currentQuestion, estimations: t.boardSessions.estimates };

/** `id` : une partie à moi, un défi d'une de mes classes, ou un jeu que je peux ouvrir. */
async function trouver(tx: Tx, qui: Qui, id: string): Promise<Partie | null> {
  const enPartie = (s: { id: string; jeu: string; defi: string | null; classe: string | null; question: number; estimations: Record<string, Estimation> }): Partie => ({ session: s, jeu: s.jeu, defi: s.defi && s.classe ? { id: s.defi, classe: s.classe } : null });
  const [s] = await tx.select(COLONNES).from(t.boardSessions).where(and(eq(t.boardSessions.id, id), eq(t.boardSessions.hostId, qui.userId), isNull(t.boardSessions.finishedAt)));
  if (s) return enPartie(s);
  const ouverte = (cle: typeof t.boardSessions.assignmentId | typeof t.boardSessions.gameId) => tx.select(COLONNES).from(t.boardSessions).where(and(eq(cle, id), eq(t.boardSessions.hostId, qui.userId), isNull(t.boardSessions.finishedAt), sql`${t.boardSessions.createdAt} > now() - interval '14 days'`)).orderBy(desc(t.boardSessions.createdAt)).limit(1);
  if (await monDefi(tx, id, qui)) {
    const [a] = await tx.select({ jeu: t.assignments.gameId, classe: t.assignments.classId }).from(t.assignments).where(eq(t.assignments.id, id));
    if (!a?.jeu) return null;
    const [o] = await ouverte(t.boardSessions.assignmentId);
    // Une partie commencée en classe se finit ; une nouvelle ne part pas sur un modèle retiré.
    if (o) return enPartie(o);
    const [permis] = await tx.select({ id: t.games.id }).from(t.games).where(and(eq(t.games.id, a.jeu), modeleActif(tx)));
    return permis ? { session: null, jeu: a.jeu, defi: { id, classe: a.classe } } : null;
  }
  const [g] = await tx.select({ id: t.games.id, permis: sql<boolean>`${modeleActif(tx)}` }).from(t.games).where(and(eq(t.games.id, id), isNull(t.games.deletedAt), eq(t.games.status, "pret")));
  if (!g) return null;
  const [o] = await ouverte(t.boardSessions.gameId);
  return o ? enPartie(o) : g.permis ? { session: null, jeu: g.id, defi: null } : null;
}
export const partieOuverte = async (tx: Tx, id: string, qui: Qui): Promise<boolean> => (await trouver(tx, qui, id)) !== null;

const memes = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" }) === 0;
/** « Le mélèze » devient « C'est le mélèze ! » ; « ORIGNAL », « orignal ». Un nom propre ne change pas. */
const dansPhrase = (s: string) => (/^(le|la|les|l['’]|un|une|des|du|de) ?/i.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s.length > 3 && s === s.toUpperCase() ? s.toLowerCase() : s);
/** Toujours le même ordre pour la même question : une page rechargée ne mélange pas les formes. */
const rang = (s: string, graine: string) => [...`${graine}${s}`].reduce((n, c) => (n * 31 + c.codePointAt(0)!) >>> 0, 7);

async function questions(tx: Tx, jeu: string): Promise<Question[]> {
  const [v] = await tx.select({ id: t.gameVersions.id }).from(t.gameVersions).where(and(eq(t.gameVersions.gameId, jeu), isNotNull(t.gameVersions.validatedAt))).orderBy(desc(t.gameVersions.version)).limit(1);
  if (!v) return [];
  const l = await tx.select({ id: t.gameItems.id, prompt: t.gameItems.prompt, answer: reponseLue, choices: t.gameItems.choices, explanation: t.gameItems.explanation }).from(t.gameItems).where(eq(t.gameItems.gameVersionId, v.id)).orderBy(asc(t.gameItems.position));
  // Au tableau, une question a un énoncé et une seule réponse courte. Un mot à retrouver tel quel n'en est pas une.
  const bonnes = l.flatMap((i) => (typeof i.answer === "string" && i.answer.length <= 60 && !memes(i.answer, i.prompt) ? [{ ...i, reponse: i.answer }] : []));
  return bonnes.map((i) => {
    const autres = [...new Set((i.choices ?? bonnes.map((b) => b.reponse)).filter((c) => !memes(c, i.reponse)))];
    const choix = i.choices && i.choices.length <= 4 ? i.choices : [i.reponse, ...autres.sort((a, b) => rang(a, i.id) - rang(b, i.id)).slice(0, 3)].sort((a, b) => rang(a, i.id) - rang(b, i.id));
    return { id: i.id, texte: i.prompt, choix: choix.length > 1 ? choix : [], reponse: dansPhrase(i.reponse), explication: i.explanation ?? "" };
  });
}

export async function chargerTableau(tx: Tx, qui: Qui, id: string): Promise<Tableau | null> {
  const p = await trouver(tx, qui, id);
  if (!p) return null;
  const q = await questions(tx, p.jeu);
  const estimations: Record<string, Estimation> = {};
  for (const [position, e] of Object.entries(p.session?.estimations ?? {})) {
    const question = q[Number(position) - 1];
    if (question) estimations[question.id] = e;
  }
  return { id: p.session?.id ?? id, jeu: p.jeu, defi: p.defi?.id ?? null, questions: q, position: Math.min(Math.max(0, (p.session?.question ?? 1) - 1), Math.max(0, q.length - 1)), estimations };
}

/** `question` commence à 0. Rend l'identifiant de la partie, créée à la première question. */
export async function compter(tx: Tx, qui: Qui, id: string, c: { question: number; estimation: Estimation | null; terminer: boolean }): Promise<{ partie: string }> {
  const p = await trouver(tx, qui, id);
  if (!p) throw new Error("Partie introuvable");
  const estimates = { ...p.session?.estimations, ...(c.estimation ? { [c.question + 1]: c.estimation } : {}) };
  const set = { estimates, currentQuestion: c.question + (c.terminer ? 1 : 2), finishedAt: c.terminer ? new Date() : null };
  if (p.session) {
    await tx.update(t.boardSessions).set(set).where(and(eq(t.boardSessions.id, p.session.id), eq(t.boardSessions.hostId, qui.userId)));
    return { partie: p.session.id };
  }
  const partie = uuidV7();
  await tx.insert(t.boardSessions).values({ id: partie, hostId: qui.userId, gameId: p.jeu, assignmentId: p.defi?.id ?? null, classId: p.defi?.classe ?? null, ...set });
  return { partie };
}
