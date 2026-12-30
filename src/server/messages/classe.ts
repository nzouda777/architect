import "server-only";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { t, uuidV7, type Tx } from "@/server/db";
import type { MessageLu } from "./index";

// Le mot d'un enseignant à tous les parents d'une classe. Chaque parent le lit dans sa propre conversation ; personne ne voit les autres,
// et les réponses restent privées. Les fonctions reçoivent la transaction de l'enseignant : la base refuse la classe d'un autre.

const f = t.threads;
const m = t.messages;
const filDe = async (tx: Tx, classe: string, moi: string) => (await tx.select({ id: f.id }).from(f).where(and(eq(f.kind, "classe"), eq(f.classId, classe), eq(f.teacherId, moi))))[0]?.id;

export async function lireMotsClasse(tx: Tx, classe: string, moi: string): Promise<MessageLu[]> {
  const fil = await filDe(tx, classe, moi);
  if (!fil) return [];
  const l = await tx.select({ id: m.id, texte: m.body, le: m.createdAt }).from(m).where(eq(m.threadId, fil)).orderBy(desc(m.createdAt), desc(m.id)).limit(100);
  return l.reverse().map((x) => ({ ...x, deMoi: true, lu: false }));
}

/** `prevenir` : un seul courriel par parent et par jour, même pour plusieurs mots. */
export async function ecrireAClasse(tx: Tx, classe: string, moi: string, texte: string): Promise<{ prevenir: boolean }> {
  await tx.insert(f).values({ id: uuidV7(), kind: "classe", classId: classe, teacherId: moi }).onConflictDoNothing();
  const fil = await filDe(tx, classe, moi);
  if (!fil) throw new Error("Fil de classe introuvable");
  const [recents] = await tx.select({ n: count() }).from(m).where(and(eq(m.threadId, fil), sql`${m.createdAt} > now() - interval '1 day'`));
  await tx.insert(m).values({ threadId: fil, senderId: moi, body: texte });
  return { prevenir: (recents?.n ?? 0) === 0 };
}
