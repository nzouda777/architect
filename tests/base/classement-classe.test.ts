import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { avecAdulte, avecEleve, avecEquipe, avecSysteme, sansIdentite, t, uuidV7 } from "@/server/db";
import { equipe } from "../acces/equipes";
import { tournoi } from "../acces/tournois";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";

type Tx = Parameters<Parameters<typeof avecEleve>[1]>[0];
let p: Proprietaire;
let m: Monde;
/** Quatre élèves de plus dans la classe d'Ana, avec tous les accords. */
let autres: string[];
let version: string;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  version = (await p.db.select({ id: t.consentVersions.id }).from(t.consentVersions).limit(1))[0]!.id;
  autres = [1, 2, 3, 4].map(() => uuidV7());
  await p.db.insert(t.students).values(autres.map((id, i) => ({ id, firstName: `Prénom${"abcd"[i]}`, lastInitial: "X.", grade: 4, schoolId: m.ecole, origin: "classe" as const, createdBy: m.anne, pseudo: `Hibou${i}-${m.marque}` })));
  await p.db.insert(t.enrollments).values(autres.map((studentId) => ({ classId: m.classeA, studentId })));
  await p.db.insert(t.consents).values(autres.flatMap((studentId) => (["compte", "tournois"] as const).map((scope) => ({ studentId, scope, granted: true, versionId: version, signerName: "Parent" }))));
});
afterAll(() => p.fermer());

const choisir = (e: string, classRanking: boolean) => avecEleve(e, (tx) => tx.insert(t.studentSettings).values({ studentId: e, classRanking }).onConflictDoUpdate({ target: t.studentSettings.studentId, set: { classRanking } }));
const accord = (studentId: string, granted: boolean, scope: "compte" | "tournois" = "tournois") => p.db.insert(t.consents).values({ studentId, scope, granted, versionId: version, signerName: "Parent" });
const jouee = async (studentId: string, points: number, plus: Partial<typeof t.attempts.$inferInsert> = {}) => {
  const id = uuidV7();
  await p.db.insert(t.attempts).values({ id, studentId, gameId: m.jeu, gameVersionId: m.version, context: "maison", status: "terminee", points, maxPoints: 100, itemCount: 10, startedAt: new Date(), finishedAt: new Date(), ...plus });
  return id;
};
const lire = (classe: string) => async (tx: Tx) => (await tx.execute<{ rang: string | null; pseudo: string; briques: string; moi: boolean }>(sql`select * from app.classement_classe(${classe}::uuid)`)).rows;
const voir = async (e: string, classe = m.classeA) => (await avecEleve(e, lire(classe))).map((x) => [x.rang && Number(x.rang), x.pseudo.split("-")[0], Number(x.briques), x.moi]);

beforeEach(async () => {
  await p.db.delete(t.attempts);
  await p.db.delete(t.studentSettings);
  await p.db.update(t.classes).set({ rankingClosed: false, archivedAt: null });
  await p.db.update(t.enrollments).set({ leftAt: null });
});
/** Ana 10 briques, puis 8, 6, 4 et 2. */
const ouvrirATous = async () => {
  for (const [i, e] of [m.ana, ...autres].entries()) {
    await choisir(e, true);
    await jouee(e, 50 - 10 * i);
  }
};

describe("classement de classe", () => {
  it("montre les trois premiers, puis ses propres briques sans dire son rang", async () => {
    await ouvrirATous();
    const premiers = [[1, "Lynx", 10, false], [2, "Hibou0", 8, false], [3, "Hibou1", 6, false]];
    expect(await voir(autres[3]!)).toEqual([...premiers, [null, "Hibou3", 2, true]]);
    expect(await voir(m.ana)).toEqual([[1, "Lynx", 10, true], ...premiers.slice(1)]);
    // Des noms de jeu et des nombres. Ni identifiant, ni prénom.
    const brut = await avecEleve(m.ana, lire(m.classeA));
    expect(Object.keys(brut[0]!)).toEqual(["rang", "pseudo", "briques", "moi"]);
    expect(JSON.stringify(brut)).not.toMatch(/Ana|Prénom|[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  it("est fermé au départ, et moins de trois participants ne donnent aucune liste", async () => {
    for (const e of [m.ana, ...autres]) await jouee(e, 50);
    expect(await voir(m.ana)).toEqual([]);
    await choisir(m.ana, true);
    await choisir(autres[0]!, true);
    expect(await voir(m.ana)).toEqual([]);
    await choisir(autres[1]!, true);
    expect(await voir(m.ana)).toHaveLength(3);
    // Celui qui n'a pas choisi ne voit rien non plus.
    expect(await voir(autres[2]!)).toEqual([]);
  });

  it("un retrait prend effet tout de suite : l'élève, son parent, sa classe, son départ", async () => {
    await ouvrirATous();
    const noms = async (e: string) => (await voir(e)).map((x) => x[1]);
    await choisir(m.ana, false);
    expect(await voir(m.ana)).toEqual([]);
    expect(await noms(autres[0]!)).toEqual(["Hibou0", "Hibou1", "Hibou2"]);
    await choisir(m.ana, true);

    await accord(m.ana, false);
    expect(await voir(m.ana)).toEqual([]);
    expect(await noms(autres[0]!)).not.toContain("Lynx");
    await accord(m.ana, true);
    expect(await noms(autres[0]!)).toContain("Lynx");

    await p.db.update(t.enrollments).set({ leftAt: new Date() }).where(eq(t.enrollments.studentId, m.ana));
    expect(await voir(m.ana)).toEqual([]);
    expect(await noms(autres[0]!)).not.toContain("Lynx");
    await p.db.update(t.enrollments).set({ leftAt: null }).where(eq(t.enrollments.studentId, m.ana));

    await avecAdulte({ userId: m.anne, espace: "enseignant" }, (tx) => tx.update(t.classes).set({ rankingClosed: true }).where(eq(t.classes.id, m.classeA)));
    expect(await voir(m.ana)).toEqual([]);
    await avecAdulte({ userId: m.anne, espace: "enseignant" }, (tx) => tx.update(t.classes).set({ rankingClosed: false }).where(eq(t.classes.id, m.classeA)));
    expect(await voir(m.ana)).toHaveLength(3);
  });

  it("l'élève seul fait son choix : ni son parent, ni un camarade, ni l'enseignante, ni une tâche", async () => {
    await choisir(m.ana, false);
    const forcer = (tx: Tx) => tx.update(t.studentSettings).set({ classRanking: true }).where(eq(t.studentSettings.studentId, m.ana));
    await expect(avecAdulte({ userId: m.parentAna, espace: "famille" }, forcer)).rejects.toMatchObject({ cause: { code: "42501" } });
    await avecEleve(m.cleo, forcer);
    await avecAdulte({ userId: m.anne, espace: "enseignant" }, forcer);
    await avecSysteme("essai", forcer).catch(() => null);
    const etat = async (e: string) => (await p.db.select({ c: t.studentSettings.classRanking }).from(t.studentSettings).where(eq(t.studentSettings.studentId, e)))[0]!.c;
    expect(await etat(m.ana)).toBe(false);
    // Le parent règle encore les lettres faciles. S'il crée la ligne, le classement reste fermé.
    await avecAdulte({ userId: m.parentAna, espace: "famille" }, (tx) => tx.update(t.studentSettings).set({ easyLetters: true }).where(eq(t.studentSettings.studentId, m.ana)));
    await avecAdulte({ userId: m.parentBen, espace: "famille" }, (tx) => tx.insert(t.studentSettings).values({ studentId: m.ben, classRanking: true }));
    expect(await etat(m.ben)).toBe(false);
  });

  it("l'enseignante d'une autre classe et l'élève ne ferment pas la classe", async () => {
    const fermer = (tx: Tx) => tx.update(t.classes).set({ rankingClosed: true }).where(eq(t.classes.id, m.classeA));
    await avecAdulte({ userId: m.bruno, espace: "enseignant" }, fermer);
    await avecEleve(m.ana, fermer);
    await avecAdulte({ userId: m.parentAna, espace: "famille" }, fermer);
    expect((await p.db.select({ c: t.classes.rankingClosed }).from(t.classes).where(eq(t.classes.id, m.classeA)))[0]!.c).toBe(false);
  });

  it("chaque rôle : rien pour une autre classe, un adulte, l'équipe, une tâche ou un visiteur", async () => {
    await ouvrirATous();
    await choisir(m.ben, true);
    await jouee(m.ben, 100);
    expect(await voir(m.ben)).toEqual([]);
    expect(await voir(m.ben, m.classeB)).toEqual([]);
    expect((await voir(m.ana)).map((x) => x[1])).not.toContain("Ours");
    for (const rien of [
      avecAdulte({ userId: m.parentAna, espace: "famille" }, lire(m.classeA)), avecAdulte({ userId: m.anne, espace: "enseignant" }, lire(m.classeA)), avecAdulte({ userId: m.direction, espace: "ecole" }, lire(m.classeA)),
      avecEquipe({ userId: m.admin }, lire(m.classeA)), avecSysteme("essai", lire(m.classeA)), sansIdentite(lire(m.classeA)),
    ]) expect(await rien).toEqual([]);
  });

  it("compte les briques des parties de cette semaine : ni la semaine passée, ni une partie refusée ou en doute, ni les achats et cadeaux", async () => {
    for (const e of [m.ana, autres[0]!, autres[1]!]) await choisir(e, true);
    const lundi = new Date((await p.db.execute<{ l: string }>(sql`select (date_trunc('week', now() at time zone 'America/Toronto') at time zone 'America/Toronto')::text as l`)).rows[0]!.l);
    const avant = new Date(lundi.getTime() - 1000);
    await jouee(m.ana, 100, { startedAt: avant, finishedAt: avant });
    await jouee(m.ana, 20, { startedAt: lundi, finishedAt: lundi });
    await jouee(m.ana, 100, { checkStatus: "refuse" });
    const doute = await jouee(m.ana, 50, { checkStatus: "a_verifier" });
    await p.db.insert(t.brickLedger).values({ studentId: m.ana, delta: 500, reason: "depart" });
    // Les autres n'ont rien cette semaine : ils participent, mais personne n'est montré avec zéro.
    expect(await voir(m.ana)).toEqual([[1, "Lynx", 4, true]]);
    expect(await voir(autres[0]!)).toEqual([[1, "Lynx", 4, false], [null, "Hibou0", 0, true]]);
    await p.db.update(t.attempts).set({ checkStatus: "valide" }).where(eq(t.attempts.id, doute));
    expect(await voir(m.ana)).toEqual([[1, "Lynx", 14, true]]);
  });

  it("un nom de jeu qui contient le prénom ne sort jamais", async () => {
    await ouvrirATous();
    await p.db.update(t.students).set({ pseudo: `ANA_4-${m.marque}` }).where(eq(t.students.id, m.ana));
    expect(JSON.stringify(await voir(autres[0]!))).not.toMatch(/ana/i);
    expect(await voir(m.ana)).toEqual([]);
    await p.db.update(t.students).set({ pseudo: `Lynx-${m.marque}` }).where(eq(t.students.id, m.ana));
  });
});

describe("tournoi : accord retiré et élève parti", () => {
  const classement = async (e: string, ligue: string) => avecEleve(e, async (tx) => (await tx.execute<{ pseudo: string }>(sql`select pseudo from app.classement(${ligue}::uuid, ${dans(-2)}, ${dans(2)}, 50)`)).rows.map((x) => x.pseudo));
  const jouer = async (x: { id: string }, e: string, classId: string | null = null) => {
    const [g] = await p.db.select({ jeu: t.tournaments.gameId, v: t.gameVersions.id }).from(t.tournaments).innerJoin(t.gameVersions, eq(t.gameVersions.gameId, t.tournaments.gameId)).where(eq(t.tournaments.id, x.id));
    await jouee(e, 50, { gameId: g!.jeu, gameVersionId: g!.v, context: "tournoi", tournamentId: x.id, classId });
  };

  it("l'accord retiré enlève l'élève du classement et de la finale, tout de suite ; redonné, il revient", async () => {
    const x = await tournoi(m, { [m.ana]: { finalist: true, readyAt: new Date() }, [m.ben]: { finalist: true } });
    await jouer(x, m.ana);
    await jouer(x, m.ben);
    const [lynx, ours] = [m.ana, m.ben].map((e) => `J${e.slice(-6)}`);
    const presence = () => avecEleve(m.ben, async (tx) => (await tx.execute(sql`select * from app.finale_presence(${x.ligue}::uuid)`)).rows[0]);
    expect((await classement(m.ben, x.ligue)).sort()).toEqual([lynx, ours].sort());
    expect(await presence()).toEqual({ finalistes: "2", presents: "1" });
    await accord(m.ana, false);
    expect(await classement(m.ben, x.ligue)).toEqual([ours]);
    expect(await classement(m.ana, x.ligue)).toEqual([]);
    expect(await presence()).toEqual({ finalistes: "1", presents: "0" });
    await accord(m.ana, true);
    expect(await classement(m.ben, x.ligue)).toHaveLength(2);
  });

  it("un élève parti quitte le tournoi de cette classe", async () => {
    const x = await tournoi(m, { [m.ana]: {}, [autres[0]!]: {} }, { classId: m.classeA });
    await jouer(x, m.ana, m.classeA);
    await jouer(x, autres[0]!, m.classeA);
    expect(await classement(autres[0]!, x.ligue)).toHaveLength(2);
    await p.db.update(t.enrollments).set({ leftAt: new Date() }).where(eq(t.enrollments.studentId, m.ana));
    expect(await classement(autres[0]!, x.ligue)).toEqual([`J${autres[0]!.slice(-6)}`]);
    expect(await classement(m.ana, x.ligue)).toEqual([]);
  });
});

describe("équipe", () => {
  const vue = (e: string, id: string) => avecEleve(e, async (tx) => ({
    noms: (await tx.execute<{ prenom: string }>(sql`select prenom from app.mon_equipe(${id}::uuid)`)).rows.map((x) => x.prenom),
    equipes: (await tx.select({ id: t.teams.id }).from(t.teams).where(eq(t.teams.id, id))).length,
  }));
  it("un élève parti ne voit plus l'équipe, et l'équipe ne le voit plus", async () => {
    const id = await equipe(m, "ana");
    expect(await vue(m.ana, id)).toEqual({ noms: ["Ana", "Cléo"], equipes: 1 });
    await p.db.update(t.enrollments).set({ leftAt: new Date() }).where(eq(t.enrollments.studentId, m.cleo));
    expect(await vue(m.ana, id)).toEqual({ noms: ["Ana"], equipes: 1 });
    expect(await vue(m.cleo, id)).toEqual({ noms: [], equipes: 0 });
  });

  it("un jeu privé reçu de son équipe se voit, sans ses versions ni ses réponses", async () => {
    const [jeu, v] = [uuidV7(), uuidV7()];
    await p.db.insert(t.games).values({ id: jeu, ownerId: m.anne, templateSlug: "enquete", title: "L'enquête d'Anne", subject: "logique", status: "pret" });
    await p.db.insert(t.gameVersions).values({ id: v, gameId: jeu, version: 1, validatedAt: new Date() });
    await p.db.insert(t.gameItems).values({ gameVersionId: v, position: 1, prompt: "Indice", answer: "Luce" });
    const lireJeu = async (tx: Tx) => ({
      jeu: (await tx.select({ id: t.games.id }).from(t.games).where(eq(t.games.id, jeu))).length,
      versions: (await tx.select({ id: t.gameVersions.id }).from(t.gameVersions).where(eq(t.gameVersions.gameId, jeu))).length,
      reponses: (await tx.select({ id: t.gameItems.id }).from(t.gameItems).where(eq(t.gameItems.gameVersionId, v))).length,
    });
    expect(await avecEleve(m.ana, lireJeu)).toEqual({ jeu: 0, versions: 0, reponses: 0 });
    const id = await equipe(m, "ana");
    await p.db.update(t.teams).set({ gameId: jeu }).where(eq(t.teams.id, id));
    expect(await avecEleve(m.ana, lireJeu)).toEqual({ jeu: 1, versions: 0, reponses: 0 });
    expect(await avecEleve(m.ben, lireJeu)).toEqual({ jeu: 0, versions: 0, reponses: 0 });
    // L'enseignante lit tout, comme avant. Le serveur aussi, pour faire jouer.
    expect(await avecAdulte({ userId: m.anne, espace: "enseignant" }, lireJeu)).toEqual({ jeu: 1, versions: 1, reponses: 1 });
    expect(await avecSysteme("contenu d'un jeu d'équipe", lireJeu)).toEqual({ jeu: 1, versions: 1, reponses: 1 });
    // Le jeu d'un inconnu mis dans l'équipe reste fermé.
    await p.db.update(t.games).set({ ownerId: m.bruno }).where(eq(t.games.id, jeu));
    expect(await avecEleve(m.ana, lireJeu)).toEqual({ jeu: 0, versions: 0, reponses: 0 });
    // Donné aussi en défi, il s'ouvre en entier, comme avant.
    await p.db.update(t.games).set({ ownerId: m.anne }).where(eq(t.games.id, jeu));
    await p.db.update(t.assignments).set({ gameId: jeu }).where(and(eq(t.assignments.id, m.defi)));
    expect(await avecEleve(m.ana, lireJeu)).toEqual({ jeu: 1, versions: 1, reponses: 1 });
    await p.db.update(t.assignments).set({ gameId: m.jeu }).where(eq(t.assignments.id, m.defi));
  });
});
