import { and, eq, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { avecAdulte, avecDossier, avecEleve, avecEquipe, avecSysteme, sansIdentite, t, uuidV7 } from "@/server/db";
import { ouvrirPourTous } from "@/server/jeux/equipes";
import { equipe } from "../acces/equipes";
import { tournoi } from "../acces/tournois";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";

let p: Proprietaire;
let m: Monde;
let mots: { jeu: string; version: string };
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  const [g] = await p.db.select({ jeu: t.games.id, version: t.gameVersions.id }).from(t.games).innerJoin(t.gameVersions, eq(t.gameVersions.gameId, t.games.id)).where(and(eq(t.games.templateSlug, "mots"), isNull(t.games.ownerId))).limit(1);
  mots = g!;
});
afterAll(() => p.fermer());
beforeEach(async () => {
  for (const x of [t.studentBadges, t.attempts, t.lessonReads, t.submissions, t.houseItems, t.playTime]) await p.db.delete(x);
});

interface Ligne extends Record<string, unknown> {
  badge: string;
  gagne_le: Date | null;
  nouveau: boolean;
  fait: number;
  sur: number;
}
const demander = async (eleve = m.ana) => avecEleve(eleve, async (tx) => (await tx.execute<Ligne>(sql`select * from app.mes_badges()`)).rows);
const badge = async (nom: string, eleve = m.ana) => {
  const l = (await demander(eleve)).find((x) => x.badge === nom)!;
  return { fait: l.fait, sur: l.sur, nouveau: l.nouveau, gagne: l.gagne_le !== null };
};
const manque = (fait: number, sur: number) => ({ fait, sur, nouveau: false, gagne: false });
const neuf = (sur: number) => ({ fait: sur, sur, nouveau: true, gagne: true });
const deja = (sur: number) => ({ fait: sur, sur, nouveau: false, gagne: true });

type Partie = Partial<typeof t.attempts.$inferInsert>;
/** Des parties finies, écrites par le propriétaire : seule la lecture est à l'essai ici. */
const parties = (n: number, plus: Partie = {}) =>
  p.db.insert(t.attempts).values(Array.from({ length: n }, () => ({ id: uuidV7(), studentId: m.ana, gameId: mots.jeu, gameVersionId: mots.version, context: "maison" as const, status: "terminee" as const, points: 0, maxPoints: 100, itemCount: 10, startedAt: dans(-0.01), finishedAt: new Date(), ...plus }))).returning({ id: t.attempts.id });
const lecons = (n: number) => p.db.insert(t.lessons).values(Array.from({ length: n }, () => ({ classId: m.classeA, ownerId: m.anne, title: "Leçon", subject: "sciences" as const, status: "visible" as const }))).returning({ id: t.lessons.id });
const defis = async (n: number) => {
  const l = await p.db.insert(t.assignments).values(Array.from({ length: n }, () => ({ classId: m.classeA, createdBy: m.anne, title: "Défi", gameId: m.jeu, status: "ouvert" as const, opensAt: dans(-1), dueAt: dans(1) }))).returning({ id: t.assignments.id });
  await p.db.insert(t.assignmentTargets).values(l.map((x) => ({ assignmentId: x.id, classId: m.classeA, studentId: m.ana })));
  return l.map((x) => x.id);
};

describe("qui peut", () => {
  it("chaque rôle : l'élève connecté seulement, et pour lui-même", async () => {
    await parties(10);
    const lire = (tx: { execute: (q: ReturnType<typeof sql>) => Promise<{ rows: unknown[] }> }) => tx.execute(sql`select * from app.mes_badges()`).then((r) => r.rows);
    expect(await avecAdulte({ userId: m.parentAna, espace: "famille" }, lire as never)).toEqual([]);
    expect(await avecAdulte({ userId: m.anne, espace: "enseignant" }, lire as never)).toEqual([]);
    expect(await avecEquipe({ userId: m.admin }, lire as never)).toEqual([]);
    expect(await avecDossier({ userId: m.admin, eleveId: m.ana, motif: "essai des badges" }, lire as never)).toEqual([]);
    expect(await avecSysteme("essai", lire as never)).toEqual([]);
    expect(await sansIdentite(lire as never)).toEqual([]);
    expect(await p.db.select().from(t.studentBadges)).toEqual([]);
    expect(await badge("champion-mots", m.ben)).toEqual(manque(0, 10));
    expect(await badge("champion-mots")).toEqual(neuf(10));
  });

  it("personne n'écrit un badge à la main : ni l'élève, ni son parent, ni l'enseignante, ni l'équipe, ni une tâche", async () => {
    const ajouter = (tx: Parameters<Parameters<typeof avecEleve>[1]>[0]) => tx.insert(t.studentBadges).values({ studentId: m.ana, badgeSlug: "un-mois" });
    const refus = { cause: { code: "42501" } };
    await expect(avecEleve(m.ana, ajouter)).rejects.toMatchObject(refus);
    await expect(avecAdulte({ userId: m.parentAna, espace: "famille" }, ajouter)).rejects.toMatchObject(refus);
    await expect(avecAdulte({ userId: m.anne, espace: "enseignant" }, ajouter)).rejects.toMatchObject(refus);
    await expect(avecEquipe({ userId: m.admin }, ajouter)).rejects.toMatchObject(refus);
    await expect(avecSysteme("essai", ajouter)).rejects.toMatchObject(refus);
    await expect(avecEleve(m.ana, (tx) => tx.update(t.studentBadges).set({ badgeSlug: "un-mois" }))).rejects.toMatchObject(refus);
    await expect(avecEleve(m.ana, (tx) => tx.delete(t.studentBadges))).rejects.toMatchObject(refus);
    await expect(avecEleve(m.ana, (tx) => tx.execute(sql`select app.parties_valables(${m.ana}::uuid)`))).rejects.toMatchObject(refus);
  });

  it("les badges d'un élève se lisent par lui et son parent, pas par un camarade ni l'autre parent", async () => {
    await parties(10);
    await demander();
    const lire = (tx: Parameters<Parameters<typeof avecEleve>[1]>[0]) => tx.select({ b: t.studentBadges.badgeSlug }).from(t.studentBadges).where(eq(t.studentBadges.studentId, m.ana));
    expect(await avecEleve(m.ana, lire)).toEqual([{ b: "champion-mots" }]);
    expect(await avecAdulte({ userId: m.parentAna, espace: "famille" }, lire)).toHaveLength(1);
    for (const rien of [avecEleve(m.cleo, lire), avecAdulte({ userId: m.parentBen, espace: "famille" }, lire), avecAdulte({ userId: m.anne, espace: "enseignant" }, lire)]) expect(await rien).toEqual([]);
  });
});

describe("les six conditions, juste avant et juste atteintes", () => {
  it("rien fait : six badges, dans l'ordre, à zéro", async () => {
    expect((await demander()).map((x) => [x.badge, x.fait, x.sur, x.nouveau])).toEqual([
      ["premiere-maison", 0, 1, false], ["dix-lecons", 0, 10, false], ["bon-coequipier", 0, 1, false], ["champion-mots", 0, 10, false], ["cinq-defis", 0, 5, false], ["un-mois", 0, 4, false],
    ]);
  });

  it("premiere-maison", async () => {
    expect(await badge("premiere-maison")).toEqual(manque(0, 1));
    await p.db.insert(t.houseItems).values({ studentId: m.ana, itemSlug: "chat" });
    expect(await badge("premiere-maison")).toEqual(neuf(1));
    // Jamais perdu, même si le décor part.
    await p.db.delete(t.houseItems);
    expect(await badge("premiere-maison")).toEqual(deja(1));
  });

  it("dix-lecons : dix leçons différentes, relire n'ajoute rien", async () => {
    const l = await lecons(10);
    const finir = (id: string) => avecEleve(m.ana, (tx) => tx.execute(sql`select app.finir_lecon(${id}::uuid)`));
    for (const x of l.slice(0, 9)) await finir(x.id);
    await finir(l[0]!.id);
    expect(await badge("dix-lecons")).toEqual(manque(9, 10));
    await finir(l[9]!.id);
    expect(await badge("dix-lecons")).toEqual(neuf(10));
  });

  it("champion-mots : dix parties, recommencer compte, zéro point compte, un autre jeu ne compte pas", async () => {
    await parties(9);
    await parties(3, { gameId: m.jeu, gameVersionId: m.version });
    await parties(1, { status: "abandonnee", finishedAt: null });
    expect(await badge("champion-mots")).toEqual(manque(9, 10));
    await parties(1);
    expect(await badge("champion-mots")).toEqual(neuf(10));
    for (const modele of ["lettres", "trous", "phrase"]) {
      await p.db.delete(t.attempts);
      const [g] = await p.db.select({ jeu: t.games.id, v: t.gameVersions.id }).from(t.games).innerJoin(t.gameVersions, eq(t.gameVersions.gameId, t.games.id)).where(and(eq(t.games.templateSlug, modele), isNull(t.games.ownerId))).limit(1);
      await parties(2, { gameId: g!.jeu, gameVersionId: g!.v, studentId: m.ben });
      expect((await badge("champion-mots", m.ben)).fait, modele).toBe(2);
    }
  });

  it("une partie refusée ne compte pas, une partie en doute compte une fois acceptée", async () => {
    await parties(9);
    await parties(2, { checkStatus: "refuse" });
    const [x] = await parties(1, { checkStatus: "a_verifier" });
    expect(await badge("champion-mots")).toEqual(manque(9, 10));
    await p.db.update(t.attempts).set({ checkStatus: "valide" }).where(eq(t.attempts.id, x!.id));
    expect(await badge("champion-mots")).toEqual(neuf(10));
  });

  it("en tournoi, un score refusé ne compte pas ; accepté par l'équipe, il compte", async () => {
    const x = await tournoi(m, { [m.ana]: { checkStatus: "a_verifier" } }, {}, "mots");
    const [jeu] = await p.db.select({ jeu: t.tournaments.gameId, v: t.gameVersions.id }).from(t.tournaments).innerJoin(t.gameVersions, eq(t.gameVersions.gameId, t.tournaments.gameId)).where(eq(t.tournaments.id, x.id));
    const enTournoi = { gameId: jeu!.jeu, gameVersionId: jeu!.v, context: "tournoi" as const, tournamentId: x.id };
    const [louche] = await parties(1, { ...enTournoi, checkStatus: "a_verifier" });
    await parties(1, enTournoi);
    const decider = (checkStatus: "ok" | "refuse") => avecEquipe({ userId: m.admin }, (tx) => tx.update(t.tournamentEntries).set({ checkStatus }).where(eq(t.tournamentEntries.id, x.entree[m.ana]!)));
    expect((await badge("champion-mots")).fait).toBe(0);
    await decider("refuse");
    expect((await badge("champion-mots")).fait).toBe(0);
    await decider("ok");
    expect((await badge("champion-mots")).fait).toBe(2);
    expect((await p.db.select({ c: t.attempts.checkStatus }).from(t.attempts).where(eq(t.attempts.id, louche!.id)))[0]!.c).toBe("valide");
  });

  it("cinq-defis : un défi manqué ne remet rien à zéro, le même défi deux fois compte une fois, un texte rendu compte", async () => {
    const l = await defis(6);
    const faire = (d: string) => parties(1, { gameId: m.jeu, gameVersionId: m.version, context: "classe", classId: m.classeA, assignmentId: d });
    await faire(l[0]!);
    await faire(l[0]!);
    await faire(l[1]!);
    // Le troisième est manqué : sa date passe sans partie.
    await p.db.update(t.assignments).set({ status: "termine", opensAt: dans(-3), dueAt: dans(-2) }).where(eq(t.assignments.id, l[2]!));
    await faire(l[3]!);
    await p.db.insert(t.submissions).values({ assignmentId: l[4]!, classId: m.classeA, studentId: m.ana, body: "Mon texte." });
    expect(await badge("cinq-defis")).toEqual(manque(4, 5));
    await parties(1, { gameId: m.jeu, gameVersionId: m.version, context: "classe", classId: m.classeA, assignmentId: l[5]!, checkStatus: "a_verifier" });
    expect(await badge("cinq-defis")).toEqual(manque(4, 5));
    await faire(l[5]!);
    expect(await badge("cinq-defis")).toEqual(neuf(5));
  });

  it("un-mois : quatre semaines différentes, pas forcément de suite, et la semaine commence le lundi à Toronto", async () => {
    // Le lundi de cette semaine à minuit, heure de Toronto, et une seconde plus tôt : deux semaines, même si l'heure universelle est la même journée.
    const [b] = (await p.db.execute<{ lundi: string; dimanche: string }>(sql`select l::text as lundi, (l - interval '1 second')::text as dimanche from (select date_trunc('week', now() at time zone 'America/Toronto') at time zone 'America/Toronto' as l) x`)).rows;
    const le = (d: string, moins = 0) => new Date(new Date(d).getTime() - moins * 7 * 86_400_000);
    const jouee = (d: Date) => parties(1, { startedAt: d, finishedAt: d });
    await jouee(le(b!.lundi));
    await jouee(new Date(le(b!.lundi).getTime() + 1000));
    expect((await badge("un-mois")).fait).toBe(1);
    await jouee(le(b!.dimanche));
    expect((await badge("un-mois")).fait).toBe(2);
    const [l] = await lecons(1);
    await p.db.insert(t.lessonReads).values({ lessonId: l!.id, studentId: m.ana, readAt: new Date(le(b!.lundi, 9).getTime() + 3 * 86_400_000) });
    expect(await badge("un-mois")).toEqual(manque(3, 4));
    await p.db.insert(t.submissions).values({ assignmentId: (await defis(1))[0]!, classId: m.classeA, studentId: m.ana, body: "Mon texte.", submittedAt: new Date(le(b!.lundi, 20).getTime() + 3 * 86_400_000) });
    expect(await badge("un-mois")).toEqual(neuf(4));
  });

  it("huit appels ensemble : un seul badge, un seul « nouveau »", async () => {
    await parties(10);
    await p.db.insert(t.houseItems).values({ studentId: m.ana, itemSlug: "chat" });
    const r = await Promise.all(Array.from({ length: 8 }, () => demander()));
    expect(r.flat().filter((x) => x.nouveau).map((x) => x.badge).sort()).toEqual(["champion-mots", "premiere-maison"]);
    for (const l of r) expect(l.filter((x) => x.gagne_le).map((x) => x.badge)).toEqual(["premiere-maison", "champion-mots"]);
    expect(await p.db.select().from(t.studentBadges)).toHaveLength(2);
  });
});

describe("bon-coequipier", () => {
  const ouvrir = async (id: string, eleve = m.ana) => {
    const [g] = await p.db.select({ jeu: t.teams.gameId, v: t.gameVersions.id }).from(t.teams).innerJoin(t.gameVersions, eq(t.gameVersions.gameId, t.teams.gameId)).where(eq(t.teams.id, id));
    const partie = uuidV7();
    await avecEleve(eleve, (tx) => tx.insert(t.attempts).values({ id: partie, studentId: eleve, gameId: g!.jeu!, gameVersionId: g!.v, context: "classe", classId: m.classeA, teamId: id, mode: "equipe", maxPoints: 100, itemCount: 1 }));
    return partie;
  };
  const finir = (partie: string, plus: Partie = {}, eleve = m.ana) => avecEleve(eleve, (tx) => tx.update(t.attempts).set({ status: "terminee", finishedAt: new Date(), points: 0, ...plus }).where(eq(t.attempts.id, partie)));

  it("demande une enquête finie avec un indice ouvert pour les autres, et s'en souvient après la partie suivante et l'équipe refaite", async () => {
    const id = await equipe(m, "ana");
    const vide = (e: string) => avecEleve(e, (tx) => tx.update(t.teamMembers).set({ clue: null }).where(and(eq(t.teamMembers.teamId, id), eq(t.teamMembers.studentId, e))));
    await finir(await ouvrir(id));
    expect(await badge("bon-coequipier")).toEqual(manque(0, 1));

    const partie = await ouvrir(id);
    await avecEleve(m.ana, (tx) => ouvrirPourTous(tx, { eleveId: m.ana }, id, 0));
    expect(await badge("bon-coequipier")).toEqual(manque(0, 1));
    await finir(partie);
    await vide(m.ana);
    await p.db.delete(t.teams).where(eq(t.teams.id, id));
    expect(await badge("bon-coequipier")).toEqual(neuf(1));
    // Cléo était dans l'équipe, sans ouvrir d'indice.
    expect((await badge("bon-coequipier", m.cleo)).fait).toBe(0);
  });

  it("l'élève ne peut pas écrire la marque, ni lever un doute sur sa partie", async () => {
    const id = await equipe(m, "ana");
    const partie = await ouvrir(id);
    await finir(partie, { clueShared: true, checkStatus: "a_verifier" });
    await avecEleve(m.ana, (tx) => tx.update(t.attempts).set({ clueShared: true }).where(eq(t.attempts.id, partie)));
    expect((await p.db.select({ c: t.attempts.clueShared }).from(t.attempts).where(eq(t.attempts.id, partie)))[0]!.c).toBe(false);
    for (const checkStatus of ["ok", "valide"] as const)
      await expect(avecEleve(m.ana, (tx) => tx.update(t.attempts).set({ checkStatus }).where(eq(t.attempts.id, partie)))).rejects.toMatchObject({ cause: { code: "23514" } });
  });
});

describe("leçon lue", () => {
  const appel = (f: "ouvrir_lecon" | "finir_lecon", id: string, e = m.ana) => avecEleve(e, async (tx) => (await tx.execute<{ r: number | boolean | null }>(sql`select ${sql.raw(`app.${f}`)}(${id}::uuid) as r`)).rows[0]!.r);
  const minutes = () => p.db.select({ n: t.playTime.minutes, classe: t.playTime.classId, genre: t.playTime.activity }).from(t.playTime).where(eq(t.playTime.studentId, m.ana));
  const reculer = (min: number) => p.db.update(t.lessonOpenings).set({ openedAt: new Date(Date.now() - min * 60_000) });

  it("compte les minutes sur le serveur, une seule fois, trente au plus", async () => {
    const [a, b] = await lecons(2);
    expect(await appel("ouvrir_lecon", a!.id)).toBe(true);
    await reculer(7);
    // Recharger la page ne remet pas l'horloge à zéro.
    await appel("ouvrir_lecon", a!.id);
    expect((await Promise.all([appel("finir_lecon", a!.id), appel("finir_lecon", a!.id)])).sort()).toEqual([0, 7]);
    expect(await minutes()).toEqual([{ n: 7, classe: m.classeA, genre: "lecon" }]);
    await appel("ouvrir_lecon", b!.id);
    await reculer(300);
    expect(await appel("finir_lecon", b!.id)).toBe(30);
    expect((await minutes())[0]!.n).toBe(37);
    expect(await p.db.select().from(t.lessonReads)).toHaveLength(2);
    expect(await p.db.select().from(t.lessonOpenings)).toHaveLength(0);
  });

  it("une leçon d'une autre classe, ou pas encore ouverte, ne se lit pas", async () => {
    const [a] = await lecons(1);
    expect(await appel("ouvrir_lecon", a!.id, m.ben)).toBe(false);
    expect(await appel("finir_lecon", a!.id, m.ben)).toBeNull();
    await p.db.update(t.lessons).set({ status: "brouillon" }).where(eq(t.lessons.id, a!.id));
    expect(await appel("finir_lecon", a!.id)).toBeNull();
    expect(await p.db.select().from(t.lessonReads)).toEqual([]);
  });

  it("la date de lecture est celle du serveur, et personne ne lit les leçons ouvertes", async () => {
    const [a] = await lecons(1);
    await avecEleve(m.ana, (tx) => tx.insert(t.lessonReads).values({ lessonId: a!.id, studentId: m.ana, readAt: dans(-40) }));
    expect((await p.db.select({ le: t.lessonReads.readAt }).from(t.lessonReads))[0]!.le.getTime()).toBeGreaterThan(Date.now() - 600_000);
    await expect(avecEleve(m.ana, (tx) => tx.select().from(t.lessonOpenings))).rejects.toMatchObject({ cause: { code: "42501" } });
  });
});
