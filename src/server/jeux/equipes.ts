import "server-only";
import { and, asc, desc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { ABSENT_APRES, ecrireOuverts, JEUX_EN_EQUIPE, lireOuverts, type Coequipier } from "@/jeux/equipe";
import { t, uuidV7, type Tx } from "@/server/db";
import type { Qui } from "@/server/eleve/commun";

// L'équipe vue par un de ses élèves. La base ne montre que ses équipes ; ici, on exige en plus qu'il soit encore dans la classe.

const [e, m] = [t.teams, t.teamMembers];

export interface MonEquipe {
  id: string;
  classe: string;
  jeu: string | null;
  modele: string | null;
}
/** Mes équipes ouvertes, dans mes classes d'aujourd'hui. */
export const mesEquipes = (tx: Tx, { eleveId }: Qui): Promise<MonEquipe[]> =>
  tx
    .select({ id: e.id, classe: e.classId, jeu: e.gameId, modele: t.games.templateSlug })
    .from(e)
    .innerJoin(m, and(eq(m.teamId, e.id), eq(m.studentId, eleveId)))
    .innerJoin(t.enrollments, and(eq(t.enrollments.classId, e.classId), eq(t.enrollments.studentId, eleveId), isNull(t.enrollments.leftAt)))
    .leftJoin(t.games, eq(t.games.id, e.gameId))
    .where(ne(e.status, "terminee"))
    .orderBy(desc(e.createdAt), desc(e.id));

export const lireEquipe = async (tx: Tx, id: string, qui: Qui): Promise<MonEquipe | null> => (await mesEquipes(tx, qui)).find((x) => x.id === id && x.modele !== null && JEUX_EN_EQUIPE.includes(x.modele)) ?? null;
export const monEquipe = async (tx: Tx, id: string, qui: Qui): Promise<boolean> => (await lireEquipe(tx, id, qui)) !== null;

/** Moi d'abord. Un prénom, jamais un identifiant d'élève. */
export async function coequipiers(tx: Tx, equipe: string): Promise<Coequipier[]> {
  const noms = await tx.execute<{ membre: string; prenom: string; moi: boolean }>(sql`select membre, prenom, moi from app.mon_equipe(${equipe}::uuid)`);
  const etats = new Map((await tx.select({ id: m.id, clue: m.clue, age: sql<number | null>`(extract(epoch from now() - ${m.readyAt}) * 1000)::float8` }).from(m).where(eq(m.teamId, equipe))).map((x) => [x.id, x]));
  return noms.rows.map((n) => {
    const x = etats.get(n.membre);
    return { ...n, la: x?.age != null && x.age < ABSENT_APRES, ouverts: lireOuverts(x?.clue ?? null) };
  });
}

/** « Je suis là », ou « je pars » : les autres n'attendent alors plus. Un élève ne signale que lui-même. */
export async function signaler(tx: Tx, { eleveId }: Qui, equipe: string, la: boolean): Promise<void> {
  await tx.update(m).set({ readyAt: la ? sql`now()` : null }).where(and(eq(m.teamId, equipe), eq(m.studentId, eleveId)));
}
/** Une partie neuve : mes indices se referment. Ceux qui les ont déjà lus les gardent dans leur partie. */
export async function reprendre(tx: Tx, { eleveId }: Qui, equipe: string): Promise<void> {
  await tx.update(m).set({ readyAt: sql`now()`, clue: null }).where(and(eq(m.teamId, equipe), eq(m.studentId, eleveId)));
}
export async function ouvrirPourTous(tx: Tx, { eleveId }: Qui, equipe: string, rang: number): Promise<void> {
  const ici = and(eq(m.teamId, equipe), eq(m.studentId, eleveId));
  const [x] = await tx.select({ clue: m.clue }).from(m).where(ici).for("update");
  if (x) await tx.update(m).set({ clue: ecrireOuverts([...lireOuverts(x.clue), rang]), readyAt: sql`now()` }).where(ici);
}

export interface PhraseDite {
  id: string;
  membre: string;
  phrase: string;
}
export const phrases = (tx: Tx) => tx.select({ slug: t.teamPhrases.slug, texte: t.teamPhrases.body }).from(t.teamPhrases).where(eq(t.teamPhrases.active, true)).orderBy(asc(t.teamPhrases.position));

/** Les trois dernières phrases des dix dernières minutes, de la plus ancienne à la plus récente. */
export async function dites(tx: Tx, equipe: string): Promise<PhraseDite[]> {
  const d = t.teamMessages;
  const l = await tx
    .select({ id: d.id, membre: m.id, phrase: t.teamPhrases.body })
    .from(d)
    .innerJoin(m, and(eq(m.teamId, d.teamId), eq(m.studentId, d.studentId)))
    .innerJoin(t.teamPhrases, eq(t.teamPhrases.slug, d.phraseSlug))
    .where(and(eq(d.teamId, equipe), gt(d.createdAt, sql`now() - interval '10 minutes'`)))
    .orderBy(desc(d.createdAt), desc(d.id))
    .limit(3);
  return l.reverse();
}
const ENTRE_DEUX = 3;
/** Une phrase de la liste, et rien d'autre. Deux touchers de suite n'en envoient qu'une. */
export async function dire(tx: Tx, { eleveId }: Qui, equipe: string, slug: string): Promise<"dite" | "inconnue" | "trop_vite"> {
  if (!(await phrases(tx)).some((p) => p.slug === slug)) return "inconnue";
  // Ma ligne sert de verrou : deux envois en même temps passent l'un après l'autre.
  await tx.select({ id: m.id }).from(m).where(and(eq(m.teamId, equipe), eq(m.studentId, eleveId))).for("update");
  const d = t.teamMessages;
  const recentes = await tx.select({ id: d.id }).from(d).where(and(eq(d.teamId, equipe), eq(d.studentId, eleveId), gt(d.createdAt, sql`clock_timestamp() - make_interval(secs => ${ENTRE_DEUX})`))).limit(1);
  if (recentes.length) return "trop_vite";
  await tx.insert(d).values({ id: uuidV7(), teamId: equipe, studentId: eleveId, phraseSlug: slug, createdAt: sql`clock_timestamp()` });
  return "dite";
}

export interface EtatEquipe {
  membres: Coequipier[];
  dites: PhraseDite[];
}
export const etatEquipe = async (tx: Tx, equipe: string): Promise<EtatEquipe> => ({ membres: await coequipiers(tx, equipe), dites: await dites(tx, equipe) });
