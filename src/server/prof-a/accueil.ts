import "server-only";
import { and, asc, between, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Accueil } from "@/ecrans/prof-a/PrfAccueil/PrfAccueil";
import type { Blocs } from "@/ecrans/prof-a/PrfOrganiser/PrfOrganiser";
import { ajouterJours, jourComplet, jourIso, jourNommeIso } from "@/i18n/dates-prof";
import { t, type Tx } from "@/server/db";
import { modeleActif } from "@/server/modeles";
import { montrable } from "@/server/prof-b/biblio";
import { avancements, blocages, courte, etatReel, travauxEnAttente, type MaClasse, type Qui } from "./commun";
import { nombreSansAccord } from "./eleves";

const CLES = { aVoir: "a_voir", defis: "defis", classes: "classes", planification: "planification", nouveautes: "nouveautes" } as const;
const DEPART: Blocs = { aVoir: true, defis: true, classes: true, planification: false, nouveautes: false };

export async function blocsAccueil(tx: Tx, qui: Qui): Promise<Blocs> {
  const [r] = await tx.select({ blocs: t.userSettings.homeBlocks }).from(t.userSettings).where(eq(t.userSettings.userId, qui.userId));
  const lu = (cle: keyof Blocs) => r?.blocs[CLES[cle]] ?? DEPART[cle];
  return { aVoir: lu("aVoir"), defis: lu("defis"), classes: lu("classes"), planification: lu("planification"), nouveautes: lu("nouveautes") };
}
export async function garderBlocs(tx: Tx, qui: Qui, b: Blocs): Promise<void> {
  const homeBlocks = Object.fromEntries(Object.entries(CLES).map(([ici, base]) => [base, b[ici as keyof Blocs]]));
  await tx.insert(t.userSettings).values({ userId: qui.userId, homeBlocks }).onConflictDoUpdate({ target: t.userSettings.userId, set: { homeBlocks } });
}

export const prenomDe = (nom: string): string => nom.trim().split(/\s+/)[0] ?? nom;

/** Ce qu'ouvre « Jouer au tableau » : la partie laissée en plan, sinon le défi le plus récent, sinon un de mes jeux. */
export async function tableauPropose(tx: Tx, qui: Qui, classes: readonly MaClasse[], maintenant: Date): Promise<string | null> {
  const [s] = await tx.select({ id: t.boardSessions.id }).from(t.boardSessions).where(and(eq(t.boardSessions.hostId, qui.userId), isNull(t.boardSessions.finishedAt), sql`${t.boardSessions.createdAt} > ${new Date(maintenant.getTime() - 14 * 86_400_000).toISOString()}::timestamptz`)).orderBy(desc(t.boardSessions.createdAt)).limit(1);
  if (s) return s.id;
  const ids = classes.map((c) => c.id);
  if (ids.length) {
    const [a] = await tx.select({ id: t.assignments.id }).from(t.assignments).where(and(inArray(t.assignments.classId, ids), eq(t.assignments.status, "ouvert"), inArray(t.assignments.gameId, tx.select({ id: t.games.id }).from(t.games).where(modeleActif(tx))), isNull(t.assignments.deletedAt))).orderBy(desc(t.assignments.opensAt)).limit(1);
    if (a) return a.id;
  }
  const [g] = await tx.select({ id: t.games.id }).from(t.games).where(and(eq(t.games.status, "pret"), isNull(t.games.deletedAt), modeleActif(tx), sql`(${t.games.ownerId} = ${qui.userId} or ${t.games.ownerId} is null)`, sql`exists (select 1 from ${t.gameItems} i join ${t.gameVersions} v on v.id = i.game_version_id where v.game_id = ${t.games.id} and i.choices is not null)`)).orderBy(sql`${t.games.ownerId} is null`, desc(t.games.updatedAt)).limit(1);
  return g?.id ?? null;
}

export async function accueil(tx: Tx, qui: Qui, classes: readonly MaClasse[], maintenant: Date): Promise<Accueil> {
  const blocs = await blocsAccueil(tx, qui);
  const ids = classes.map((c) => c.id);
  const nom = new Map(classes.map((c) => [c.id, c.nom]));
  return {
    prenom: prenomDe(qui.nom),
    date: jourComplet(maintenant),
    aVoir: blocs.aVoir ? await aVoir(tx, qui, classes) : undefined,
    defis: blocs.defis ? await defisEnCours(tx, ids, nom, maintenant) : undefined,
    classes: blocs.classes ? classes.map((c) => ({ ...courte(c), eleves: c.eleves })) : undefined,
    planification: blocs.planification ? await planification(tx, ids, nom, maintenant) : undefined,
    nouveautes: blocs.nouveautes
      ? await tx.select({ id: t.libraryItems.id, titre: t.games.title, auteur: t.libraryItems.authorLabel }).from(t.libraryItems).innerJoin(t.games, eq(t.games.id, t.libraryItems.gameId)).where(and(eq(t.libraryItems.status, "publie"), eq(t.games.status, "pret"), isNull(t.games.deletedAt), montrable(tx), sql`${t.libraryItems.sharedBy} is distinct from ${qui.userId}`)).orderBy(desc(t.libraryItems.publishedAt)).limit(3)
      : undefined,
    tableau: await tableauPropose(tx, qui, classes, maintenant),
  };
}

async function aVoir(tx: Tx, qui: Qui, classes: readonly MaClasse[]): Promise<NonNullable<Accueil["aVoir"]>> {
  const pire = (await blocages(tx, classes.map((c) => c.id))).sort((a, b) => b.eleves.length - a.eleves.length)[0];
  const classe = classes.find((c) => c.id === pire?.classe);
  const textes = await travauxEnAttente(tx, qui);
  const [ia] = await tx
    .select({ n: sql<number>`count(*) over ()::int`, cours: t.courses.title })
    .from(t.aiJobs)
    .innerJoin(t.courses, and(eq(t.courses.id, t.aiJobs.courseId), isNull(t.courses.deletedAt)))
    .where(and(eq(t.aiJobs.userId, qui.userId), eq(t.aiJobs.kind, "proposition"), eq(t.aiJobs.status, "pret")))
    .orderBy(desc(t.aiJobs.createdAt))
    .limit(1);
  const attentes: { classe: string; nombre: number }[] = [];
  for (const c of classes) attentes.push({ classe: c.id, nombre: await nombreSansAccord(tx, c.id) });
  const accords = attentes.sort((a, b) => b.nombre - a.nombre)[0];
  return {
    blocage: pire && classe ? { eleves: pire.eleves.length, notion: pire.notion, classe: courte(classe) } : undefined,
    textes: textes[0] ? { nombre: textes.length, titre: textes[0].titre, premier: textes[0].id } : undefined,
    jeuxIA: ia ? { nombre: ia.n, cours: ia.cours } : undefined,
    accords: accords?.nombre ? accords : undefined,
  };
}

async function defisEnCours(tx: Tx, ids: string[], nom: Map<string, string>, maintenant: Date): Promise<Accueil["defis"]> {
  if (!ids.length) return [];
  const l = await tx
    .select({ id: t.assignments.id, titre: t.assignments.title, classe: t.assignments.classId, status: t.assignments.status, opensAt: t.assignments.opensAt, dueAt: t.assignments.dueAt })
    .from(t.assignments)
    .where(and(inArray(t.assignments.classId, ids), eq(t.assignments.kind, "defi"), isNull(t.assignments.deletedAt), isNull(t.assignments.sequenceTitle), inArray(t.assignments.status, ["ouvert", "programme"])))
    .orderBy(desc(t.assignments.opensAt), desc(t.assignments.id));
  const ouverts = l.filter((a) => etatReel(a, maintenant) === "ouvert").slice(0, 5);
  const faits = await avancements(tx, ouverts.map((a) => a.id));
  return ouverts.map((a) => ({ id: a.id, titre: a.titre, classe: nom.get(a.classe) ?? "", ...(faits.get(a.id) ?? { faits: 0, total: 0 }) }));
}

async function planification(tx: Tx, ids: string[], nom: Map<string, string>, maintenant: Date): Promise<Accueil["planification"]> {
  if (!ids.length) return [];
  const debut = jourIso(maintenant);
  const l = await tx
    .select({ id: t.planItems.id, jour: t.planItems.day, titre: t.planItems.title, detail: t.planItems.detail, classe: t.planItems.classId })
    .from(t.planItems)
    .where(and(inArray(t.planItems.classId, ids), between(t.planItems.day, debut, ajouterJours(debut, 4))))
    .orderBy(asc(t.planItems.day), asc(t.planItems.position))
    .limit(10);
  return l.map((p) => ({ id: p.id, jour: jourNommeIso(p.jour), titre: p.titre, detail: p.detail || (nom.get(p.classe) ?? "") }));
}

/** Tant qu'aucune classe n'a d'élève : les trois étapes. */
export const premiereVisite = (classes: readonly MaClasse[]): boolean => classes.every((c) => c.eleves === 0);
