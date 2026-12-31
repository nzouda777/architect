import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EtatPartie } from "@/jeux/partie";
import { avancer, depart, estSuite, type Source } from "@/jeux/moteur";
import { MODELES_JOUABLES, reglesDe } from "@/jeux/regles";
import { abandonner, jouer, ouvrir } from "@/server/actions/jeux";
import { avecAdulte, avecEleve, t, uuidV7 } from "@/server/db";
import { lireBriques } from "@/server/eleve/niveau";
import { lireDefi, lireMesClasses } from "@/server/eleve/lectures";
import { jouerGeste, lireIntro, ouvrirPartie } from "@/server/jeux/parties";
import { gesteEnTexte } from "@/server/reponses";
import { momentLocal } from "@/server/temps-de-jeu";
import { JOUEURS, type Geste } from "../aide/joueurs";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { eleveConnecte } from "./sessions";
import type { Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let ana: Visiteur;
let ben: Visiteur;

beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  [ana, ben] = [(await eleveConnecte(m.ana)).v, (await eleveConnecte(m.ben)).v];
});
afterAll(() => p.fermer());

const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Etat = EtatPartie & { attendre?: number };
const donnees = (r: { reponse: unknown }) => {
  const x = r.reponse as { donnees?: Etat } | null;
  if (!x?.donnees) throw new Error(JSON.stringify(r));
  return x.donnees;
};
const partieDe = async (id: string) => (await p.db.select().from(t.attempts).where(eq(t.attempts.id, id)))[0]!;
const briquesDe = async (id: string) => (await p.db.select({ n: t.brickLedger.delta }).from(t.brickLedger).where(eq(t.brickLedger.attemptId, id))).map((x) => x.n);
const gestesDe = (id: string) => p.db.select().from(t.attemptEvents).where(eq(t.attemptEvents.attemptId, id)).orderBy(t.attemptEvents.seq);

/** Un geste à la vitesse d'une main : le serveur dit combien attendre. */
async function geste(v: Visiteur, partie: string, seq: number, g: Geste): Promise<Etat> {
  for (;;) {
    // Ces tests jouent bien plus de 120 gestes par minute.
    await p.db.delete(t.rateLimits);
    const r = donnees(await v.action(jouer, { partie, seq, geste: g }));
    if ((r.etat as string) !== "trop_vite") return r;
    await attendre(r.attendre! + 5);
  }
}
/** Le joueur de test relit le contenu en base, avec le rôle de migration : lui seul connaît les réponses. */
async function solution(partie: string) {
  const a = await partieDe(partie);
  const [v] = await p.db.select().from(t.gameVersions).where(eq(t.gameVersions.id, a.gameVersionId));
  const lignes = await p.db.select().from(t.gameItems).where(eq(t.gameItems.gameVersionId, a.gameVersionId)).orderBy(t.gameItems.position);
  const [g] = await p.db.select().from(t.games).where(eq(t.games.id, a.gameId));
  const regles = reglesDe(g!.templateSlug)!;
  const source = { contenu: v!.content, lignes: lignes.map((l) => ({ id: l.id, prompt: l.prompt, answer: String(l.answer), ...(l.choices ? { choices: l.choices } : {}), ...(l.explanation ? { explanation: l.explanation } : {}) })) } as Source;
  return { ...JOUEURS[g!.templateSlug]!, regles, j: regles.lire(source, partie)! };
}
async function finir(v: Visiteur, e: Etat, faux = 0): Promise<{ fin: Etat; attendu: number }> {
  const s = await solution(e.partie);
  let q = depart(s.regles, s.j);
  let etat = e;
  for (const g of await gestesDe(e.partie)) if (!estSuite(g.answer)) q = avancer(s.regles, s.j, q, g.answer)!.partie;
  let reste = faux;
  while (etat.etat === "en_cours") {
    const f = reste > 0 ? s.faux(s.j as never, q.etat as never) : null;
    if (f) reste--;
    const g = f ?? s.juste(s.j as never, q.etat as never);
    q = avancer(s.regles, s.j, q, g)!.partie;
    etat = await geste(v, e.partie, etat.seq, g);
    expect(etat).toMatchObject({ seq: q.gestes, points: q.points });
  }
  return { fin: etat, attendu: q.points };
}
const commencer = async (v: Visiteur, lieu: object) => {
  const r = donnees(await v.action(ouvrir, lieu));
  expect(r.etat).toBe("en_cours");
  return r;
};

/** Un jeu d'enseignant donné en devoir à la classe d'Ana. */
async function devoir(modele: string, o: { max?: number; ouvert?: boolean; publie?: boolean; pour?: string } = {}) {
  const [jeu, version, defi] = [uuidV7(), uuidV7(), uuidV7()];
  const [src] = await p.db.select({ id: t.gameVersions.id, contenu: t.gameVersions.content }).from(t.gameVersions).innerJoin(t.games, eq(t.games.id, t.gameVersions.gameId)).where(and(sql`${t.games.ownerId} is null`, eq(t.games.templateSlug, modele)));
  const lignes = await p.db.select().from(t.gameItems).where(eq(t.gameItems.gameVersionId, src!.id)).orderBy(t.gameItems.position);
  await p.db.insert(t.games).values({ id: jeu, ownerId: m.anne, templateSlug: modele, title: `Devoir ${modele}`, subject: "sciences", skillSlug: m.notion, status: "pret" });
  await p.db.insert(t.gameVersions).values({ id: version, gameId: jeu, version: 1, content: src!.contenu, ...(o.publie === false ? {} : { validatedBy: m.anne, validatedAt: new Date() }) });
  await p.db.insert(t.gameItems).values(lignes.map(({ prompt, answer, choices, explanation, position }) => ({ gameVersionId: version, prompt, answer, choices, explanation, position })));
  await p.db.insert(t.assignments).values({ id: defi, classId: m.classeA, createdBy: m.anne, title: `Devoir ${modele}`, gameId: jeu, status: "ouvert", opensAt: dans(-2), dueAt: o.ouvert === false ? dans(-1) : dans(3), maxAttempts: o.max ?? null });
  await p.db.insert(t.assignmentTargets).values({ assignmentId: defi, classId: m.classeA, studentId: o.pour ?? m.ana });
  return { jeu, version, defi };
}

describe("chaque jeu contre la vraie base", () => {
  it.each(MODELES_JOUABLES)("%s : tout juste, puis tout faux", async (modele) => {
    const un = await commencer(ana, { modele });
    const { fin, attendu } = await finir(ana, un);
    expect(fin.fin).toMatchObject({ max: attendu, briques: attendu / 5 });
    const a = await partieDe(un.partie);
    expect(a).toMatchObject({ status: "terminee", points: attendu, maxPoints: attendu, firstTryCorrect: a.itemCount, context: "maison", classId: null });
    expect(await briquesDe(un.partie)).toEqual([attendu / 5]);

    const deux = await commencer(ana, { modele });
    expect(deux.partie).not.toBe(un.partie);
    const rate = await finir(ana, deux, modele === "mots" ? 3 : 60);
    const b = await partieDe(deux.partie);
    expect(b).toMatchObject({ status: "terminee", points: rate.attendu, maxPoints: attendu });
    expect(await briquesDe(deux.partie)).toEqual(rate.attendu ? [rate.attendu / 5] : []);
    if (modele !== "mots") expect(b.firstTryCorrect).toBeLessThan(b.itemCount);
  }, 60_000);

  it.each(MODELES_JOUABLES)("%s : quittée puis reprise au même endroit, puis abandonnée", async (modele) => {
    const un = await commencer(ben, { modele });
    const s = await solution(un.partie);
    const suite = await geste(ben, un.partie, 0, (modele === "frise" ? s.faux : s.juste)(s.j as never, s.regles.debut(s.j) as never)!);
    // Un autre appareil : même partie, même mélange, mêmes points.
    const repris = await commencer((await eleveConnecte(m.ben)).v, { modele });
    expect(repris).toMatchObject({ partie: un.partie, seq: suite.seq, points: suite.points, vue: suite.vue });
    expect(donnees(await ben.action(abandonner, { partie: un.partie })).etat).toBe("abandonnee");
    expect(donnees(await ben.action(abandonner, { partie: un.partie })).etat).toBe("deja_finie");
    expect(await partieDe(un.partie)).toMatchObject({ status: "abandonnee", points: 0 });
    expect(await briquesDe(un.partie)).toEqual([]);
    expect(donnees(await ben.action(jouer, { partie: un.partie, seq: 1, geste: { passer: true } })).etat).toBe("absent");
    const neuf = await commencer(ben, { modele });
    expect(neuf).toMatchObject({ seq: 0, points: 0 });
    expect(neuf.partie).not.toBe(un.partie);
    const encore = await commencer(ben, { modele, recommencer: true });
    expect(encore.partie).not.toBe(neuf.partie);
    expect((await partieDe(neuf.partie)).status).toBe("abandonnee");
  }, 30_000);
});

const TRICHES: Record<string, Geste[]> = {
  lettres: [{ mot: "MAÇO" }, { mot: "MAÇONS" }, { mot: "ZZZZZ" }, { mot: "" }, { aide: "MAÇON" }, { aide: "XYZ" }, { mot: "MAÇON", points: 40 }, { mot: "PLOMBIER" }],
  bingo: [{ coche: "Bonus" }, { coche: "81" }, { coche: "1000" }, { coche: 42 }, { absente: false }, { coche: "42", absente: true }, { coche: "42", points: 60 }],
  cartes: [{ note: "trouve" }, { note: "oublie" }, { retourner: true, note: "trouve" }, { retourner: false }, { note: "parfait" }, { verso: true }],
  trous: [{ trou: 0, mot: "inventé" }, { trou: 9, mot: "mammifère" }, { trou: -1, mot: "mammifère" }, { trou: 0.5, mot: "mammifère" }, { trou: 0 }, { trou: 0, mot: "Saint-Laurent", juste: true }],
  frise: [{ train: [] }, { train: Array(5).fill("Fondation de Québec") }, { train: ["1608", "1642", "1867", "1885", "1965"] }, { train: ["Fondation de Québec", "Fondation de Montréal", "Naissance de la Confédération", "Fin du chemin de fer vers le Pacifique"] }, { train: null }],
  carte: [{ lieu: "XX" }, { lieu: "bc" }, { lieu: "toString" }, { lieu: ["BC", "AB"] }, { lieu: "BC", rang: 5 }],
  enquete: [{ accuser: "Théo" }, { accuser: "Personne" }, { indice: 4 }, { indice: -1 }, { indice: 0, accuser: "Théo" }, { ecarter: "Luce" }],
};

describe("triche", () => {
  it("les champs ajoutés à la demande sont refusés", async () => {
    const e = await commencer(ana, { modele: "tri" });
    const etat = async (x: object) => ((await ana.action(jouer, x)).reponse as { etat: string }).etat;
    const g = { etal: "Fruits" };
    for (const x of [{ partie: e.partie, seq: 0, geste: g, points: 80 }, { partie: e.partie, seq: 0, geste: g, status: "terminee" }, { partie: e.partie, seq: -1, geste: g }, { partie: e.partie, seq: 0 }, { partie: e.partie, seq: 0, geste: "Fruits" }, { partie: e.partie, seq: 0, geste: { etal: "x".repeat(3000) } }]) expect(await etat(x)).toBe("invalide");
    expect(donnees(await ana.action(jouer, { partie: e.partie, seq: 0, geste: { ...g, points: 80 } })).etat).toBe("impossible");
    expect(donnees(await ana.action(jouer, { partie: e.partie, seq: 0, geste: { ...g, juste: true } })).etat).toBe("impossible");
    expect(((await ana.action(ouvrir, { modele: "tri", points: 80 })).reponse as { etat: string }).etat).toBe("invalide");
    expect(await gestesDe(e.partie)).toEqual([]);
  });

  it("la partie d'un autre élève n'existe pas", async () => {
    const e = await commencer(ana, { modele: "tri" });
    for (const [action, corps] of [[jouer, { partie: e.partie, seq: 0, geste: { etal: "Fruits" } }], [abandonner, { partie: e.partie }]] as const) expect(((await ben.action(action as typeof jouer, corps)).reponse as { etat: string }).etat).toBe("refuse");
    // Même en contournant le premier contrôle, la base ne montre rien.
    expect((await avecEleve(m.ben, (tx) => jouerGeste(tx, { eleveId: m.ben }, { partie: e.partie, seq: 0, geste: { etal: "Fruits" } }, async () => null))).reponse).toEqual({ etat: "absent" });
    expect((await avecEleve(m.ben, (tx) => jouerGeste(tx, { eleveId: m.ana }, { partie: e.partie, seq: 0, geste: { etal: "Fruits" } }, async () => null))).reponse).toEqual({ etat: "absent" });
    expect(await gestesDe(e.partie)).toEqual([]);
  });

  // Des gestes propres à chaque jeu : annoncer sa note, sauter une étape, toucher ce qui n'existe pas. Rien n'est écrit, aucun point.
  it.each(Object.entries(TRICHES))("%s : ses gestes trafiqués sont refusés", async (modele, gestes) => {
    const e = await commencer(ana, { modele, recommencer: true });
    for (const g of gestes) expect(donnees(await ana.action(jouer, { partie: e.partie, seq: 0, geste: g })).etat, JSON.stringify(g)).toBe("impossible");
    expect(await gestesDe(e.partie)).toEqual([]);
    expect(await partieDe(e.partie)).toMatchObject({ status: "en_cours", points: 0 });
  });

  it("frise : une correction écrit une ligne par wagon ; les réécrire ou les sauter ne donne rien", async () => {
    const e = await commencer(ana, { modele: "frise", recommencer: true });
    const s = await solution(e.partie);
    const [un, deux] = [s.faux(s.j as never, s.regles.debut(s.j) as never)!, s.juste(s.j as never, s.regles.debut(s.j) as never)];
    const apres = await geste(ana, e.partie, 0, un);
    const lignes = await gestesDe(e.partie);
    expect(lignes).toHaveLength(6);
    expect(apres.seq).toBe(6);
    expect(lignes.reduce((n, x) => n + x.points, 0)).toBe(apres.points);
    // Le même départ renvoyé, au même numéro ou au milieu de la correction, ne se rejoue pas.
    for (const seq of [0, 1, 5]) expect(donnees(await ana.action(jouer, { partie: e.partie, seq, geste: deux })).points).toBe(apres.points);
    expect(await gestesDe(e.partie)).toHaveLength(6);
    const { fin } = await finir(ana, apres);
    const a = await partieDe(e.partie);
    expect(fin.points).toBe(a.points);
    expect((await gestesDe(e.partie)).filter((x) => x.correct)).toHaveLength(5);
  });

  it("enquête : l'accusation juste envoyée dix fois ensemble paie une fois", async () => {
    let e = await commencer(ana, { modele: "enquete", recommencer: true });
    for (const k of [0, 1, 2, 3]) e = await geste(ana, e.partie, e.seq, { indice: k });
    await p.db.delete(t.rateLimits);
    await attendre(400);
    await Promise.all(Array.from({ length: 10 }, () => ana.action(jouer, { partie: e.partie, seq: e.seq, geste: { accuser: "Théo" } })));
    expect(await partieDe(e.partie)).toMatchObject({ status: "terminee", points: 40, maxPoints: 40, firstTryCorrect: 4, itemCount: 4 });
    expect(await briquesDe(e.partie)).toEqual([8]);
  });

  it("dix envois simultanés du même dernier geste donnent les briques une fois", async () => {
    let e = await commencer(ana, { modele: "tri", recommencer: true });
    const s = await solution(e.partie);
    let q = depart(s.regles, s.j);
    for (let i = 0; i < 7; i++) {
      const g = s.juste(s.j as never, q.etat as never);
      q = avancer(s.regles, s.j, q, g)!.partie;
      e = await geste(ana, e.partie, i, g);
    }
    await attendre(300);
    const avant = await avecEleve(m.ana, (tx) => lireBriques(tx, m.ana));
    const dernier = { partie: e.partie, seq: 7, geste: s.juste(s.j as never, q.etat as never) };
    const r = await Promise.all(Array.from({ length: 10 }, () => ana.action(jouer, dernier)));
    for (const x of r) expect(donnees(x)).toMatchObject({ etat: "finie", points: 80, seq: 8 });
    expect(await briquesDe(e.partie)).toEqual([16]);
    expect(await gestesDe(e.partie)).toHaveLength(8);
    expect((await avecEleve(m.ana, (tx) => lireBriques(tx, m.ana))).solde).toBe(avant.solde + 16);
    // Une partie finie ne se rejoue pas.
    expect(donnees(await ana.action(jouer, { ...dernier, seq: 8 }))).toMatchObject({ etat: "finie", points: 80, retour: null });
    expect(await gestesDe(e.partie)).toHaveLength(8);
  });

  it("un geste répété ne compte qu'une fois, un geste en avance non plus", async () => {
    const e = await commencer(ana, { modele: "tri", recommencer: true });
    const g = { partie: e.partie, seq: 0, geste: { etal: "Fruits" } };
    const r = await Promise.all([ana.action(jouer, g), ana.action(jouer, g)]);
    expect(r.map((x) => donnees(x).points)).toEqual([10, 10]);
    expect(donnees(await ana.action(jouer, { ...g, seq: 5 }))).toMatchObject({ seq: 1, points: 10, retour: null });
    expect(await gestesDe(e.partie)).toHaveLength(1);
  });

  it("deux ouvertures simultanées donnent la même partie", async () => {
    const r = await Promise.all(Array.from({ length: 5 }, () => ben.action(ouvrir, { modele: "quiz" })));
    expect(new Set(r.map((x) => donnees(x).partie)).size).toBe(1);
  });

  it("trop vite pour une main : refusé, et une partie parfaite trop rapide attend une personne sans perdre ses briques", async () => {
    const e = await commencer(ana, { modele: "calcul", recommencer: true });
    await geste(ana, e.partie, 0, { choix: "56" });
    // Le geste d'avant est daté dans une minute : le suivant est trop rapide, même sur une machine lente.
    const dater = (quand: ReturnType<typeof sql>) => p.db.update(t.attemptEvents).set({ createdAt: quand }).where(eq(t.attemptEvents.attemptId, e.partie));
    await dater(sql`now() + interval '1 minute'`);
    const vite = donnees(await ana.action(jouer, { partie: e.partie, seq: 1, geste: { choix: "83" } }));
    expect(vite.etat).toBe("trop_vite");
    expect(vite.attendre).toBeGreaterThan(0);
    expect(await gestesDe(e.partie)).toHaveLength(1);
    await dater(sql`now()`);
    await finir(ana, { ...e, seq: 1 });
    expect(await partieDe(e.partie)).toMatchObject({ checkStatus: "a_verifier", checkReason: "trop_rapide", points: 50 });
    expect(await briquesDe(e.partie)).toEqual([10]);
  }, 20_000);

  it("la base refuse un score plus grand que le possible, et une écriture sur un autre élève", async () => {
    const e = await commencer(ana, { modele: "quiz", recommencer: true });
    const ecrire = (eleve: string, v: object) => avecEleve(eleve, (tx) => tx.update(t.attempts).set(v).where(eq(t.attempts.id, e.partie)).returning());
    await expect(ecrire(m.ana, { points: 5000 })).rejects.toThrow();
    await expect(ecrire(m.ana, { maxPoints: 5000 })).rejects.toThrow();
    await expect(ecrire(m.ana, { points: 7 })).rejects.toThrow();
    expect(await ecrire(m.ben, { points: 10 })).toEqual([]);
  });
});

describe("ce qui ne s'ouvre pas", () => {
  const refus = async (v: Visiteur, lieu: object) => donnees(await v.action(ouvrir, lieu)).etat as string;
  it("modèle inconnu, jeu non relu, jeu supprimé, défi d'un autre, défi fermé", async () => {
    expect(await refus(ana, { modele: "inconnu" })).toBe("absent");
    expect(await refus(ana, { modele: "constructor" })).toBe("absent");
    expect(await refus(ana, { modele: "tri", jeu: uuidV7() })).toBe("absent");
    const pasRelu = await devoir("tri", { publie: false });
    expect(await refus(ana, { modele: "tri", defi: pasRelu.defi })).toBe("absent");
    const ferme = await devoir("tri", { ouvert: false });
    expect(await refus(ana, { modele: "tri", defi: ferme.defi })).toBe("ferme");
    const ok = await devoir("tri");
    expect(await refus(ben, { modele: "tri", defi: ok.defi })).toBe("absent");
    // Le jeu privé d'un enseignant ne se joue pas hors de son devoir, et un devoir de tri n'ouvre pas le quiz.
    expect(await refus(ana, { modele: "tri", jeu: ok.jeu })).toBe("absent");
    expect(await refus(ana, { modele: "quiz", defi: ok.defi })).toBe("absent");
    await p.db.update(t.games).set({ deletedAt: new Date() }).where(eq(t.games.id, ok.jeu));
    expect(await refus(ana, { modele: "tri", defi: ok.defi })).toBe("absent");
  });
  it("un modèle désactivé se ferme pour tous, et se rouvre", async () => {
    const actif = (status: "actif" | "desactive") => p.db.update(t.gameTemplates).set({ status }).where(eq(t.gameTemplates.slug, "phrase"));
    await actif("desactive");
    expect(await refus(ana, { modele: "phrase" })).toBe("absent");
    expect(await avecEleve(m.ana, (tx) => lireIntro(tx, { eleveId: m.ana }, { modele: "phrase" }))).toEqual({ etat: "absent" });
    await actif("actif");
    expect(await refus(ana, { modele: "phrase" })).toBe("en_cours");
  });
  it("temps de jeu fini : la pause, sauf pour un devoir", async () => {
    await p.db.insert(t.playLimits).values({ studentId: m.ana, updatedBy: m.parentAna, schoolDayMinutes: 15, weekendMinutes: 15 });
    // Le jour de Toronto : le soir, celui d'UTC est déjà demain.
    await p.db.insert(t.playTime).values({ studentId: m.ana, day: momentLocal(new Date()).jour, classId: null, activity: "jeu", minutes: 60 }).onConflictDoUpdate({ target: [t.playTime.studentId, t.playTime.day, t.playTime.classId, t.playTime.activity], set: { minutes: 60 } });
    try {
      expect((await ana.action(ouvrir, { modele: "tri" })).vers).toBe("/eleve/pause");
      const { defi } = await devoir("tri");
      expect(await refus(ana, { modele: "tri", defi })).toBe("en_cours");
    } finally {
      await p.db.delete(t.playLimits).where(eq(t.playLimits.studentId, m.ana));
    }
  });
});

describe("un devoir", () => {
  it("fini, il est fait pour l'élève, l'enseignant et le parent ; ses essais sont comptés", async () => {
    const { defi } = await devoir("quiz", { max: 2 });
    const qui = { eleveId: m.ana };
    const intro = () => avecEleve(m.ana, (tx) => lireIntro(tx, qui, { modele: "quiz", defi }));
    expect(await intro()).toMatchObject({ etat: "pret", intro: { titre: "Devoir quiz", architect: false, enCours: false, defi: { reste: 2 } } });
    const e = await commencer(ana, { modele: "quiz", defi });
    expect(await partieDe(e.partie)).toMatchObject({ context: "classe", classId: m.classeA, assignmentId: defi });
    // Dans un devoir, recommencer rend la partie en cours : aucun essai perdu.
    expect((await commencer(ana, { modele: "quiz", defi, recommencer: true })).partie).toBe(e.partie);
    expect(await intro()).toMatchObject({ intro: { enCours: true, defi: { reste: 1 } } });
    const { attendu } = await finir(ana, e, 1);
    expect(attendu).toBe(45);
    expect((await avecEleve(m.ana, (tx) => lireDefi(tx, qui, defi))).resultat).toEqual({ points: 45, sur: 50 });
    expect((await avecEleve(m.ana, (tx) => lireMesClasses(tx, qui))).taches.some((x) => x.id === defi)).toBe(false);
    const cible = (tx: Parameters<Parameters<typeof avecAdulte>[1]>[0]) => tx.select({ fait: t.assignmentTargets.completedAt, points: t.assignmentTargets.bestPoints }).from(t.assignmentTargets).where(and(eq(t.assignmentTargets.assignmentId, defi), eq(t.assignmentTargets.studentId, m.ana)));
    for (const x of [{ userId: m.anne, espace: "enseignant" as const }, { userId: m.parentAna, espace: "famille" as const }]) expect(await avecAdulte(x, cible)).toEqual([{ fait: expect.any(Date), points: 45 }]);
    // Le second essai, moins bon, garde le meilleur résultat ; le troisième n'existe pas.
    await finir(ana, await commencer(ana, { modele: "quiz", defi }), 60);
    expect((await avecEleve(m.ana, (tx) => lireDefi(tx, qui, defi))).resultat).toEqual({ points: 45, sur: 50 });
    expect(donnees(await ana.action(ouvrir, { modele: "quiz", defi })).etat).toBe("epuise");
    expect(await intro()).toEqual({ etat: "epuise" });
  }, 40_000);

  it("met à jour la notion de la classe et le temps de jeu, sans toucher à la maison", async () => {
    const [n] = await p.db.select().from(t.skillProgress).where(and(eq(t.skillProgress.studentId, m.ana), eq(t.skillProgress.skillSlug, m.notion), eq(t.skillProgress.classId, m.classeA)));
    // Deux parties de quiz données par la classe : 4 justes sur 5, puis 0 sur 5.
    expect(n!.percent).toBe(40);
    const [maison] = await p.db.select().from(t.skillProgress).where(and(eq(t.skillProgress.studentId, m.ana), eq(t.skillProgress.skillSlug, m.notion), sql`${t.skillProgress.classId} is null`));
    expect(maison!.percent).toBe(90);
  });

  it("compte les minutes jouées à la maison, pauses coupées à deux minutes, partie abandonnée comprise", async () => {
    const minutes = async () => (await p.db.select({ n: t.playTime.minutes }).from(t.playTime).where(and(eq(t.playTime.studentId, m.ben), sql`${t.playTime.classId} is null`))).reduce((s, x) => s + x.n, 0);
    const avant = await minutes();
    const e = await commencer(ben, { modele: "tri", recommencer: true });
    // La partie a commencé il y a dix minutes : l'élève était parti, deux minutes comptent.
    await p.client.query("alter table attempts disable trigger user");
    await p.db.update(t.attempts).set({ startedAt: new Date(Date.now() - 600_000) }).where(eq(t.attempts.id, e.partie));
    await p.client.query("alter table attempts enable trigger user");
    await geste(ben, e.partie, 0, { etal: "Fruits" });
    await ben.action(abandonner, { partie: e.partie });
    expect((await minutes()) - avant).toBe(2);
  });
});

describe("tournoi", () => {
  it("ni explication ni « À retenir » : le navigateur ne reçoit jamais une réponse", async () => {
    const [jeu] = await p.db.select({ id: t.games.id, version: t.gameVersions.id }).from(t.games).innerJoin(t.gameVersions, eq(t.gameVersions.gameId, t.games.id)).where(and(sql`${t.games.ownerId} is null`, eq(t.games.templateSlug, "quiz")));
    const [tournoi, partie] = [uuidV7(), uuidV7()];
    await p.db.insert(t.tournaments).values({ id: tournoi, name: "Essai", gameId: jeu!.id, scope: "canada", status: "ouvert", startsAt: dans(-1), endsAt: dans(1) } as typeof t.tournaments.$inferInsert);
    await p.db.insert(t.attempts).values({ id: partie, studentId: m.ben, gameId: jeu!.id, gameVersionId: jeu!.version, context: "tournoi", tournamentId: tournoi, maxPoints: 50, itemCount: 5 });
    const faux = await geste(ben, partie, 0, { choix: "Toronto" });
    expect(faux.retour).toEqual({ ton: "faux", message: { cle: "faux" } });
    const { fin } = await finir(ben, faux);
    expect(fin.fin).toEqual({ max: 50, briques: 9, retenir: null });
    expect(JSON.stringify(fin)).not.toContain("explication");
  });
});

it("ouvrir depuis le serveur sans élève connu ne donne rien", async () => {
  await expect(avecEleve(uuidV7(), (tx) => ouvrirPartie(tx, { eleveId: uuidV7() }, { modele: "tri" }))).rejects.toThrow();
});

it("dit à l'enseignant ce que l'élève a répondu, jamais un numéro de carte ou de case", () => {
  expect([{ choix: "10" }, { etal: "Fruits" }, { mots: ["Le", "chat", "dort"] }, { mot: "MAÇNO" }, { suite: "wagon 3" }, { coche: "42" }, { absente: true }, { trou: 1, mot: "blanc" }, { lieu: "MB" }, { note: "hesite" }, { accuser: "Rose" }, "le sapin", 7].map(gesteEnTexte)).toEqual(["10", "Fruits", "Le chat dort", "MAÇNO", "wagon 3", "42", "Je ne l'ai pas sur ma carte", "blanc", "le Manitoba", "Hésité", "Rose", "le sapin", "7"]);
  for (const g of [{ carte: 5 }, { de: 3, a: 9 }, { passer: true }, { aide: "MA" }, { retourner: true }, { indice: 2 }, { train: ["a", "b"] }, { lieu: "toString" }, null, true]) expect(gesteEnTexte(g)).toBe("");
});

describe("serre des souvenirs : les cartes reviennent au bon moment", () => {
  it("à la maison, les cartes oubliées d'abord ; un devoir les montre toutes, sans promesse", async () => {
    type Vue = { recto: string; total: number; suivi: boolean };
    let e = await commencer(ben, { modele: "cartes", recommencer: true });
    const premier = (e.vue as unknown as Vue).recto;
    for (let i = 0; i < 5; i++) {
      e = await geste(ben, e.partie, e.seq, { retourner: true });
      e = await geste(ben, e.partie, e.seq, { note: i === 0 ? "trouve" : i === 1 ? "hesite" : "oublie" });
    }
    const deux = (await commencer(ben, { modele: "cartes" })).vue as unknown as Vue;
    expect(deux).toMatchObject({ total: 3, suivi: true });
    expect(deux.recto).not.toBe(premier);
    // Trois jours plus tard, la carte hésitée revient ; huit jours plus tard, toutes.
    for (const [jours, total] of [[3, 4], [5, 5]] as const) {
      await p.db.execute(sql`update attempt_events set created_at = created_at - make_interval(days => ${jours}) where attempt_id = ${e.partie}`);
      await p.db.execute(sql`update attempts set started_at = started_at - make_interval(days => ${jours}) where id = ${e.partie}`);
      expect(((await commencer(ben, { modele: "cartes", recommencer: true })).vue as unknown as Vue).total).toBe(total);
    }
    const { defi } = await devoir("cartes");
    expect((await commencer(ana, { modele: "cartes", defi })).vue).toMatchObject({ total: 5, suivi: false });
  }, 30_000);
});
