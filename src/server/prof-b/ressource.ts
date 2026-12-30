import "server-only";
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import { createTranslator } from "next-intl";
import type { Bloc, RessourceVue } from "@/ecrans/prof-b/Ressource/Ressource";
import { messages } from "@/messages";
import { t, uuidV7, type Tx } from "@/server/db";
import { courte, type MaClasse, type Qui } from "@/server/prof-a/commun";

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "prof-b.Ressource" });
const l = t.lessons;

/** La base rend mes leçons, celles de mes classes et celles d'Architect. */
export const leconLisible = async (tx: Tx, id: string): Promise<boolean> => (await tx.select({ id: l.id }).from(l).where(eq(l.id, id))).length > 0;
export const maLecon = async (tx: Tx, id: string, qui: Pick<Qui, "userId">): Promise<boolean> => (await tx.select({ id: l.id }).from(l).where(and(eq(l.id, id), eq(l.ownerId, qui.userId)))).length > 0;

export async function lireRessource(tx: Tx, qui: Qui, id: string, classes: readonly MaClasse[]): Promise<RessourceVue | null> {
  const [x] = await tx.select().from(l).where(eq(l.id, id));
  if (!x) return null;
  const voisines = x.sequenceTitle ? await tx.select({ titre: l.title }).from(l).where(and(eq(l.sequenceTitle, x.sequenceTitle), ne(l.id, id), ne(l.title, x.title), x.ownerId ? eq(l.ownerId, x.ownerId) : isNull(l.ownerId))).orderBy(asc(l.title)).limit(4) : [];
  const jeux = x.courseId ? await tx.select({ titre: t.games.title }).from(t.games).where(and(eq(t.games.courseId, x.courseId), eq(t.games.ownerId, qui.userId), eq(t.games.status, "pret"), isNull(t.games.deletedAt))).orderBy(asc(t.games.title)).limit(4) : [];
  const suite = [...jeux.map((j) => texte("jeuNomme", { titre: j.titre })), ...new Set(voisines.map((v) => texte("leconNommee", { titre: v.titre }))), ...(x.materials ? [texte("materiel", { materiel: x.materials.charAt(0).toLowerCase() + x.materials.slice(1) })] : [])].join(", ");
  const pages = (x.pages.length ? x.pages : [[]]).map((p, i): Bloc[] => [...(i === 0 ? [{ genre: "consigne" as const, texte: texte("lis") }] : []), ...p.map((phrase, rang) => ({ genre: "phrase" as const, texte: phrase, rang }))]);
  if (x.summary) pages.at(-1)!.push({ genre: "retiens", texte: x.summary });
  return {
    lecon: id,
    titre: x.title,
    matiere: x.subject,
    annee: x.grade ?? classes.find((c) => c.id === x.classId)?.annee ?? classes[0]?.annee ?? 1,
    minutes: x.minutes,
    corrige: false,
    pages,
    sequence: suite ? `${suite.charAt(0).toUpperCase()}${suite.slice(1)}.` : null,
    reel: { modifiable: x.ownerId === qui.userId, classes: classes.map(courte) },
  };
}

export async function modifier(tx: Tx, qui: Qui, id: string, d: { quoi: "titre"; texte: string } | { quoi: "phrase"; page: number; rang: number; texte: string }): Promise<boolean> {
  const [x] = await tx.select({ pages: l.pages }).from(l).where(and(eq(l.id, id), eq(l.ownerId, qui.userId))).for("update");
  if (!x) return false;
  if (d.quoi === "titre") {
    await tx.update(l).set({ title: d.texte, updatedAt: new Date() }).where(eq(l.id, id));
    return true;
  }
  if (x.pages[d.page]?.[d.rang] === undefined) return false;
  await tx.update(l).set({ pages: x.pages.map((p, i) => (i === d.page ? p.map((s, k) => (k === d.rang ? d.texte : s)) : p)), updatedAt: new Date() }).where(eq(l.id, id));
  return true;
}

/** Une leçon appartient à une seule classe : pour une autre classe, on en fait une copie. La donner deux fois ne fait rien de plus. */
export async function donner(tx: Tx, qui: Qui, id: string, classe: string): Promise<void> {
  const [x] = await tx.select().from(l).where(eq(l.id, id));
  if (!x) throw new Error("Leçon introuvable");
  const visible = { status: "visible" as const, visibleAt: new Date(), updatedAt: new Date() };
  if (x.ownerId === qui.userId && (x.classId === classe || x.classId === null)) {
    if (x.status !== "visible" || x.classId === null) await tx.update(l).set({ classId: classe, ...visible }).where(eq(l.id, id));
    return;
  }
  const [deja] = await tx.select({ id: l.id, status: l.status }).from(l).where(and(eq(l.classId, classe), eq(l.title, x.title), eq(l.ownerId, qui.userId))).limit(1);
  if (deja) {
    if (deja.status !== "visible") await tx.update(l).set(visible).where(eq(l.id, deja.id));
    return;
  }
  await tx.insert(l).values({ id: uuidV7(), ownerId: qui.userId, classId: classe, courseId: x.ownerId === qui.userId ? x.courseId : null, title: x.title, subject: x.subject, grade: x.grade, minutes: x.minutes, pages: x.pages, summary: x.summary, materials: x.materials, sequenceTitle: x.sequenceTitle, ...visible });
}
