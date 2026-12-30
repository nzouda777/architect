import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { avecAdulte, avecEleve, avecSysteme, baseAuth, compterEssai, consommerQuota, rendreQuota, t, uuidV7 } from "@/server/db";
import { lireBriques, niveauDe } from "@/server/eleve/niveau";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";

let p: Proprietaire;
let m: Monde;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
});
afterAll(() => p.fermer());

const briques = async (eleve: string) => (await p.db.select({ n: sql<number>`coalesce(sum(${t.brickLedger.delta}), 0)::int` }).from(t.brickLedger).where(eq(t.brickLedger.studentId, eleve)))[0]!.n;
const partie = (plus: Partial<typeof t.attempts.$inferInsert> = {}) => ({ id: uuidV7(), studentId: m.ana, gameId: m.jeu, gameVersionId: m.version, context: "maison" as const, maxPoints: 100, itemCount: 10, ...plus });
const finie = (points: number) => ({ status: "terminee" as const, points, finishedAt: new Date(), durationSeconds: 120 });

describe("quotas", () => {
  it("ne dépassent jamais la limite, même avec 40 demandes à la fois", async () => {
    const q = { compteur: "jeu_ia" as const, periode: "2026-12-01", limite: 5 };
    const r = await Promise.all(Array.from({ length: 40 }, () => avecAdulte({ userId: m.anne, espace: "enseignant" }, (tx) => consommerQuota(tx, q))));
    expect(r.filter((x) => x !== null).sort()).toEqual([1, 2, 3, 4, 5]);
    // Un échec de l'IA rend sa place, une seule.
    await avecSysteme("ia en échec", (tx) => rendreQuota(tx, { userId: m.anne, compteur: "jeu_ia", periode: q.periode }));
    const encore = await Promise.all([1, 2, 3].map(() => avecAdulte({ userId: m.anne, espace: "enseignant" }, (tx) => consommerQuota(tx, q))));
    expect(encore.filter((x) => x !== null)).toEqual([5]);
  });

  it("refusent une limite nulle, une quantité négative et le quota d'un autre", async () => {
    const q = { compteur: "export" as const, periode: "2026-12-01", limite: 5 };
    const anne = { userId: m.anne, espace: "enseignant" as const };
    expect(await avecAdulte(anne, (tx) => consommerQuota(tx, { ...q, limite: 0 }))).toBeNull();
    expect(await avecAdulte(anne, (tx) => consommerQuota(tx, { ...q, quantite: -3 }))).toBeNull();
    expect(await avecAdulte(anne, (tx) => consommerQuota(tx, q))).toBe(1);
    await avecAdulte({ userId: m.bruno, espace: "enseignant" }, (tx) => rendreQuota(tx, { userId: m.anne, compteur: "export", periode: q.periode }));
    expect(await avecAdulte(anne, (tx) => consommerQuota(tx, q))).toBe(2);
  });
});

describe("limite d'essais", () => {
  it("compte juste avec des demandes simultanées, puis bloque de plus en plus longtemps", async () => {
    const e = { action: "essai", cle: uuidV7(), max: 5, fenetreSecondes: 60, blocageSecondes: 60 };
    const r = await Promise.all(Array.from({ length: 20 }, () => compterEssai(baseAuth(), e)));
    expect(r.filter((x) => x.autorise).length).toBe(5);
    const bloque = await compterEssai(baseAuth(), e);
    expect(bloque.autorise).toBe(false);
    expect(bloque.attendreSecondes).toBeGreaterThan(50);
    expect(bloque.attendreSecondes).toBeLessThanOrEqual(60);
    // Le blocage se termine : on repart à un, et le prochain blocage est deux fois plus long.
    await p.client.query("update rate_limits set blocked_until = now() - interval '1 second' where key = $1", [e.cle]);
    expect((await compterEssai(baseAuth(), e)).autorise).toBe(true);
    for (let i = 0; i < 5; i++) await compterEssai(baseAuth(), e);
    expect((await compterEssai(baseAuth(), e)).attendreSecondes).toBeGreaterThan(100);
  });

  it("ne mélange pas deux élèves du même réseau", async () => {
    const e = { action: "code", max: 1, fenetreSecondes: 60 };
    expect((await compterEssai(baseAuth(), { ...e, cle: uuidV7() })).autorise).toBe(true);
    expect((await compterEssai(baseAuth(), { ...e, cle: uuidV7() })).autorise).toBe(true);
  });
});

describe("parties et briques", () => {
  it("donnent une brique pour cinq points, une seule fois", async () => {
    const avant = await briques(m.ana);
    const a = partie();
    await avecEleve(m.ana, async (tx) => {
      await tx.insert(t.attempts).values(a);
      await tx.update(t.attempts).set(finie(55)).where(eq(t.attempts.id, a.id));
    });
    expect((await briques(m.ana)) - avant).toBe(11);
    // Une partie finie ne se rejoue pas, ni par le navigateur, ni par erreur.
    await expect(avecEleve(m.ana, (tx) => tx.update(t.attempts).set({ points: 100 }).where(eq(t.attempts.id, a.id)))).rejects.toMatchObject({ cause: { message: "Cette partie est déjà finie" } });
    await expect(avecEleve(m.ana, (tx) => tx.insert(t.attempts).values(a))).rejects.toMatchObject({ cause: { code: "23505" } });
    expect((await briques(m.ana)) - avant).toBe(11);
  });

  it("respectent le nombre d'essais du défi, même avec plusieurs onglets", async () => {
    const jouer = () => avecEleve(m.ana, (tx) => tx.insert(t.attempts).values(partie({ context: "classe", classId: m.classeA, assignmentId: m.defi })));
    const r = await Promise.allSettled(Array.from({ length: 8 }, jouer));
    expect(r.filter((x) => x.status === "fulfilled").length).toBe(3);
  });

  it("gardent le meilleur résultat du défi", async () => {
    const [une, deux] = await p.db.select().from(t.attempts).where(and(eq(t.attempts.assignmentId, m.defi), eq(t.attempts.studentId, m.ana)));
    for (const [a, points] of [[une!, 80], [deux!, 30]] as const) await avecEleve(m.ana, (tx) => tx.update(t.attempts).set(finie(points)).where(eq(t.attempts.id, a.id)));
    const [cible] = await p.db.select().from(t.assignmentTargets).where(and(eq(t.assignmentTargets.assignmentId, m.defi), eq(t.assignmentTargets.studentId, m.ana)));
    expect(cible).toMatchObject({ bestPoints: 80, maxPoints: 100 });
    expect(cible!.completedAt).not.toBeNull();
  });

  it("refusent un défi non donné, une classe étrangère et une classe sur une partie à la maison", async () => {
    const essayer = (qui: string, plus: Partial<typeof t.attempts.$inferInsert>) => avecEleve(qui, (tx) => tx.insert(t.attempts).values(partie({ studentId: qui, ...plus })));
    await expect(essayer(m.ben, { context: "classe", classId: m.classeA, assignmentId: m.defi })).rejects.toThrow();
    await expect(essayer(m.ben, { context: "classe", classId: m.classeA })).rejects.toThrow();
    await expect(essayer(m.ana, { context: "maison", classId: m.classeA })).rejects.toThrow();
  });

  it("n'achètent pas deux fois, et jamais à crédit", async () => {
    const decor = `serre-${m.marque}`;
    const cher = `chateau-${m.marque}`;
    await p.db.insert(t.houseCatalog).values([{ slug: decor, name: "Serre", bricks: 10, position: 1 }, { slug: cher, name: "Château", bricks: 30_000, position: 2 }]);
    const avant = await briques(m.ana);
    const niveau = () => avecEleve(m.ana, (tx) => lireBriques(tx, m.ana));
    const gagnees = (await niveau()).gagnees;
    const acheter = (d: string) => avecEleve(m.ana, async (tx) => (await tx.execute<{ resultat: string }>(sql`select resultat from app.acheter_decor(${d})`)).rows[0]!.resultat);
    const r = await Promise.all(Array.from({ length: 6 }, () => acheter(decor)));
    expect(r.filter((x) => x === "achete").length).toBe(1);
    expect(await acheter(cher)).toBe("pas_assez");
    expect(await briques(m.ana)).toBe(avant - 10);
    // Le solde baisse, pas le niveau.
    expect(await niveau()).toMatchObject({ solde: avant - 10, gagnees, ...niveauDe(gagnees) });
  });
  it("cent briques font un niveau", () => {
    expect([0, 99, 100, 340, 400].map(niveauDe)).toEqual([
      { niveau: 1, encore: 100, avance: 0 },
      { niveau: 1, encore: 1, avance: 99 },
      { niveau: 2, encore: 100, avance: 0 },
      { niveau: 4, encore: 60, avance: 40 },
      { niveau: 5, encore: 100, avance: 0 },
    ]);
  });
});

describe("tournoi", () => {
  it("demande l'accord du parent, compte cinq parties et ne montre que des pseudos", async () => {
    const tournoi = uuidV7();
    const ligue = uuidV7();
    await p.db.insert(t.tournaments).values({ id: tournoi, name: "Essai", gameId: m.jeu, status: "ouvert", startsAt: dans(-7), endsAt: dans(7) });
    await p.db.insert(t.leagues).values({ id: ligue, tournamentId: tournoi, grade: 4 });
    const inscrire = (e: string) => avecEleve(e, async (tx) => (await tx.execute<{ id: string | null }>(sql`select app.inscrire_tournoi(${ligue}::uuid) as id`)).rows[0]!.id);
    await p.db.update(t.students).set({ pseudo: `Hibou-${m.marque}` }).where(eq(t.students.id, m.cleo));
    await expect(inscrire(m.cleo)).rejects.toMatchObject({ cause: { message: "Accord du parent manquant pour les tournois" } });
    expect(await inscrire(m.ana)).toBeTruthy();
    expect(await inscrire(m.ben)).toBeTruthy();

    const jouer = (studentId: string, points: number) => avecEleve(studentId, async (tx) => {
      const a = partie({ studentId, context: "tournoi", tournamentId: tournoi });
      await tx.insert(t.attempts).values(a);
      await tx.update(t.attempts).set(finie(points)).where(eq(t.attempts.id, a.id));
    });
    for (const n of [50, 50, 50, 50, 50, 10, 10]) await jouer(m.ana, n);
    for (const n of [60, 60, 60]) await jouer(m.ben, n);
    const voir = (e: string) => avecEleve(e, async (tx) => (await tx.execute(sql`select * from app.classement(${ligue}::uuid, ${dans(-1)}, ${dans(1)}, 1)`)).rows);
    expect(await voir(m.ana)).toEqual([{ rang: "1", pseudo: `Lynx-${m.marque}`, points: "250", moi: true }]);
    expect(await voir(m.ben)).toEqual([
      { rang: "1", pseudo: `Lynx-${m.marque}`, points: "250", moi: false },
      { rang: "2", pseudo: `Ours-${m.marque}`, points: "180", moi: true },
    ]);
    expect(await voir(m.cleo)).toEqual([]);
  });
});

describe("entrée des élèves, par architect_auth", () => {
  const entrer = async (eleve: string, image: string, preuve: { code?: string; carte?: string }) =>
    (await baseAuth().execute<{ resultat: string; essais_restants: number }>(sql`select * from connexion.entrer_par_image(${eleve}::uuid, ${preuve.code ?? null}, ${preuve.carte ?? null}, ${image}, ${uuidV7()}, now() + interval '20 hours')`)).rows[0]!;

  it("montre les prénoms seulement après un code valide et un accord", async () => {
    const lire = async (code: string) => (await baseAuth().execute<{ prenom: string }>(sql`select prenom from connexion.eleves_par_code(${code})`)).rows.map((x) => x.prenom);
    expect(await lire(m.codeA.toLowerCase())).toEqual(["Ana", "Cléo"]);
    expect(await lire("FAUX-0000")).toEqual([]);
    await avecSysteme("test", (tx) => tx.update(t.classCodes).set({ revokedAt: new Date() }).where(eq(t.classCodes.classId, m.classeA)));
    expect(await lire(m.codeA)).toEqual([]);
    await avecSysteme("test", (tx) => tx.update(t.classCodes).set({ revokedAt: null }).where(eq(t.classCodes.classId, m.classeA)));
  });

  it("ferme l'image après trois erreurs, même simultanées, prévient l'enseignante et rouvre avec la carte", async () => {
    const carte = uuidV7();
    await avecAdulte({ userId: m.anne, espace: "enseignant" }, (tx) => tx.insert(t.studentCredentials).values({ studentId: m.ana, imageHash: "bonne", cardHash: carte, cardIssuedAt: new Date() }));
    const r = await Promise.all(Array.from({ length: 6 }, () => entrer(m.ana, "fausse", { code: m.codeA })));
    expect(r.filter((x) => x.resultat === "faux").length).toBe(2);
    expect(await entrer(m.ana, "bonne", { code: m.codeA })).toEqual({ resultat: "bloque", essais_restants: 0 });
    expect((await p.db.select().from(t.notifications).where(eq(t.notifications.userId, m.anne))).map((x) => x.kind)).toEqual(["carte_bloquee"]);
    const jeton = uuidV7();
    expect((await baseAuth().execute<{ e: string }>(sql`select connexion.entrer_par_carte(${carte}, ${jeton}, now() + interval '1 hour') as e`)).rows[0]!.e).toBe(m.ana);
    expect((await entrer(m.ana, "bonne", { code: m.codeA })).resultat).toBe("ouvert");
    const session = async () => (await baseAuth().execute<{ eleve: string }>(sql`select eleve from connexion.session_eleve(${jeton})`)).rows;
    expect(await session()).toEqual([{ eleve: m.ana }]);
    await baseAuth().execute(sql`select connexion.fermer_session_eleve(${jeton})`);
    expect(await session()).toEqual([]);
  });

  it("refuse la bonne image sans code ni carte de cet élève", async () => {
    expect((await entrer(m.ana, "bonne", {})).resultat).toBe("refuse");
    expect((await entrer(m.ben, "bonne", { code: m.codeA })).resultat).toBe("refuse");
  });

  it("ouvre la session de l'enfant pour son parent seulement", async () => {
    const ouvrir = async (parent: string) => (await baseAuth().execute<{ ok: boolean }>(sql`select connexion.entrer_par_parent(${parent}::uuid, ${m.ana}::uuid, ${uuidV7()}, now() + interval '1 hour') as ok`)).rows[0]!.ok;
    expect(await ouvrir(m.parentAna)).toBe(true);
    expect(await ouvrir(m.parentBen)).toBe(false);
  });
});

describe("accord et invitation", () => {
  const demande = async (jeton: string, studentId: string) => {
    const [v] = await p.db.select().from(t.consentVersions).orderBy(sql`version desc`).limit(1);
    await p.db.insert(t.consentRequests).values({ studentId, classId: m.classeA, versionId: v!.id, requestedBy: m.anne, parentEmail: m.courriel("parentben"), tokenHash: jeton, expiresAt: dans(30) });
  };
  const repondre = async (jeton: string, compte: boolean) =>
    (await baseAuth().execute<{ ok: boolean }>(sql`select connexion.repondre_accord(${jeton}, 'Parent Ben', ${compte}, true, true) as ok`)).rows[0]!.ok;

  it("se donne une fois, puis l'enfant rejoint l'espace du parent au même courriel", async () => {
    const jeton = uuidV7();
    await demande(jeton, m.cleo);
    const vue = (await baseAuth().execute(sql`select prenom, classe, statut from connexion.accord_par_jeton(${jeton})`)).rows;
    expect(vue).toEqual([{ prenom: "Cléo", classe: "4e A", statut: "envoyee" }]);
    const rattacher = (userId: string) => avecAdulte({ userId, espace: "famille" }, async (tx) => (await tx.execute<{ e: string | null }>(sql`select app.rattacher_enfant(${jeton}) as e`)).rows[0]!.e);
    expect(await rattacher(m.parentBen)).toBeNull();
    expect(await Promise.all([repondre(jeton, true), repondre(jeton, true)])).toEqual(expect.arrayContaining([true, false]));
    expect(await rattacher(m.parentAna)).toBeNull();
    expect(await rattacher(m.parentBen)).toBe(m.cleo);
  });

  it("refusé : tout est refusé, le courriel est effacé et l'élève n'entre plus", async () => {
    const jeton = uuidV7();
    await demande(jeton, m.cleo);
    expect(await repondre(jeton, false)).toBe(true);
    const [q] = await p.db.select().from(t.consentRequests).where(eq(t.consentRequests.tokenHash, jeton));
    expect(q).toMatchObject({ status: "refusee", parentEmail: null });
    expect((await baseAuth().execute<{ prenom: string }>(sql`select prenom from connexion.eleves_par_code(${m.codeA})`)).rows.map((x) => x.prenom)).toEqual(["Ana"]);
  });

  it("invitation : seulement la personne invitée, une seule fois", async () => {
    const jeton = uuidV7();
    await avecAdulte({ userId: m.direction, espace: "ecole" }, (tx) => tx.insert(t.invitations).values({ kind: "enseignant", email: m.courriel("parentben"), schoolId: m.ecole, invitedBy: m.direction, tokenHash: jeton, expiresAt: dans(7) }));
    const accepter = (userId: string) => avecAdulte({ userId, espace: "enseignant" }, async (tx) => (await tx.execute<{ genre: string }>(sql`select genre from app.accepter_invitation(${jeton})`)).rows);
    expect(await accepter(m.parentAna)).toEqual([]);
    expect(await accepter(m.parentBen)).toEqual([{ genre: "enseignant" }]);
    expect(await accepter(m.parentBen)).toEqual([]);
    // La direction n'invite que pour son école.
    await expect(avecAdulte({ userId: m.autreDirection, espace: "ecole" }, (tx) => tx.insert(t.invitations).values({ kind: "direction", email: m.courriel("x"), schoolId: m.ecole, invitedBy: m.autreDirection, tokenHash: uuidV7(), expiresAt: dans(7) }))).rejects.toThrow();
  });
});

describe("code d'école", () => {
  it("fait entrer un enseignant dans une école sous licence, et ne rétablit pas une personne retirée", async () => {
    const code = `ESSAI-${m.marque.toUpperCase()}`;
    await p.db.update(t.schools).set({ joinCode: code }).where(eq(t.schools.id, m.autreEcole));
    const entrer = (userId: string, espace: "enseignant" | "famille" = "enseignant") =>
      avecAdulte({ userId, espace }, async (tx) => (await tx.execute<{ e: string | null }>(sql`select app.rejoindre_ecole(${code.toLowerCase()}) as e`)).rows[0]!.e);
    expect(await entrer(m.bruno)).toBeNull(); // pas de licence
    await p.db.insert(t.licences).values({ schoolId: m.autreEcole, seats: 10, pricePerSeatCents: 500, startsOn: "2020-01-01", endsOn: "2090-01-01", status: "active" });
    expect(await entrer(m.parentAna, "famille")).toBeNull();
    expect(await entrer(m.bruno)).toBe(m.autreEcole);
    await p.db.update(t.memberships).set({ status: "retire" }).where(and(eq(t.memberships.userId, m.bruno), eq(t.memberships.schoolId, m.autreEcole)));
    expect(await entrer(m.bruno)).toBeNull();
  });
});

describe("identifiants", () => {
  it("sont des UUID v7, dans la base comme dans l'application", async () => {
    const v7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(uuidV7()).toMatch(v7);
    const r = await p.client.query<{ id: string }>("select app.uuid_v7() as id from generate_series(1, 200)");
    expect(r.rows.every((x) => v7.test(x.id))).toBe(true);
    expect(new Set(r.rows.map((x) => x.id)).size).toBe(200);
  });
});
