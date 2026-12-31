import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { GesteDate, JeuGarde, Paquet } from "@/jeux/hors/paquet";
import { avancer, briquesDe, depart, type Source } from "@/jeux/moteur";
import { reglesDe } from "@/jeux/regles";
import { envoyerHors, preparerHors } from "@/server/actions/hors-ligne";
import { avecEleve, t } from "@/server/db";
import { recevoir } from "@/server/jeux/hors-ligne";
import { empreinte } from "@/server/securite/empreintes";
import { JOUEURS } from "../aide/joueurs";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { eleveConnecte } from "./sessions";
import type { Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let ana: Visiteur;
let ben: Visiteur;
beforeAll(async () => {
  p = await proprietaire();
});
beforeEach(async () => {
  await p.db.delete(t.rateLimits);
  m = await creerMonde(p);
  // Le devoir de ce monde est vide : on lui donne le contenu d'un vrai jeu.
  const [src] = await p.db.select({ v: t.gameVersions.id, contenu: t.gameVersions.content }).from(t.gameVersions).innerJoin(t.games, eq(t.games.id, t.gameVersions.gameId)).where(eq(t.games.templateSlug, "quiz")).orderBy(t.games.createdAt).limit(1);
  const lignes = await p.db.select().from(t.gameItems).where(eq(t.gameItems.gameVersionId, src!.v));
  await p.db.update(t.gameVersions).set({ content: src!.contenu }).where(eq(t.gameVersions.id, m.version));
  await p.db.insert(t.gameItems).values(lignes.map(({ prompt, answer, choices, explanation, position }) => ({ gameVersionId: m.version, prompt, answer, choices, explanation, position })));
  [ana, ben] = [(await eleveConnecte(m.ana)).v, (await eleveConnecte(m.ben)).v];
});
afterAll(() => p.fermer());

const ok = <D>(r: { reponse: { etat: string } | null }): D => {
  if (r.reponse?.etat !== "ok") throw new Error(JSON.stringify(r));
  return (r.reponse as unknown as { donnees: D }).donnees;
};
const paquet = async (v: Visiteur) => ok<Paquet>(await v.action(preparerHors));
/** Une partie parfaite, au rythme d'un enfant. */
function jouee(j: JeuGarde, pas = 5000) {
  const r = reglesDe(j.modele)!;
  const contenu = r.lire(j.source as Source, j.partie)!;
  let q = depart(r, contenu);
  const gestes: GesteDate[] = [];
  while (!r.finie(contenu, q.etat)) {
    const g = JOUEURS[j.modele]!.juste(contenu as never, q.etat as never);
    q = avancer(r, contenu, q, g)!.partie;
    gestes.push({ g, t: (gestes.length + 1) * pas });
  }
  const duree = gestes.at(-1)!.t;
  return { envoi: { billet: j.billet, signature: j.signature, debut: Date.now() - duree, gestes }, points: q.points, duree };
}
/** Comme si le billet avait été émis plus tôt : sans cela, une partie de deux minutes ne tient pas entre l'émission et l'envoi. */
function vieillir(eleve: string, j: JeuGarde, ms: number): JeuGarde {
  const b = JSON.parse(Buffer.from(j.billet, "base64url").toString()) as { e: number };
  const billet = Buffer.from(JSON.stringify({ ...b, e: b.e - ms })).toString("base64url");
  return { ...j, billet, signature: empreinte("limite", "hors-ligne", eleve, billet) };
}
const HEURE = 3_600_000;
const partie = async (id: string) => (await p.db.select().from(t.attempts).where(eq(t.attempts.id, id)))[0];
const briques = async (eleve: string) => (await p.db.select().from(t.brickLedger).where(eq(t.brickLedger.studentId, eleve))).reduce((n, x) => n + x.delta, 0);

describe("le paquet", () => {
  it("devoirs d'abord, ni tournoi ni équipe, et toujours les mêmes parties dans la journée", async () => {
    const [un, deux] = [await paquet(ana), await paquet(ana)];
    expect(un.jeux[0]).toMatchObject({ defi: true, modele: "quiz" });
    expect(un.jeux.map((j) => j.partie)).toEqual(deux.jeux.map((j) => j.partie));
    expect(un.jeux.filter((j) => !j.defi).length).toBeLessThanOrEqual(4);
    // L'appareil n'apprend ni identifiant d'élève, ni nom de famille.
    expect(JSON.stringify(un)).not.toContain(m.ana);
    expect(JSON.stringify(un.jeux.map((j) => Buffer.from(j.billet, "base64url").toString()))).not.toContain(m.ana);
    expect(await partie(un.jeux[0]!.partie)).toBeUndefined();
  });
});

describe("ce qui revient", () => {
  it("chaque jeu du paquet, joué en entier, est recalculé au point près", async () => {
    for (const brut of (await paquet(ana)).jeux) {
      const j = vieillir(m.ana, brut, HEURE);
      const { envoi, points } = jouee(j);
      expect(ok(await ana.action(envoyerHors, envoi)), j.modele).toEqual({ etat: "comptee", briques: briquesDe(points) });
      expect(await partie(j.partie), j.modele).toMatchObject({ studentId: m.ana, offline: true, status: "terminee", points, checkStatus: "ok", context: j.defi ? "classe" : "maison", assignmentId: j.defi ? m.defi : null });
    }
    // Joués aujourd'hui : plus aucun billet, même en redemandant.
    expect((await paquet(ana)).jeux).toEqual([]);
    const [cible] = await p.db.select().from(t.assignmentTargets).where(eq(t.assignmentTargets.studentId, m.ana));
    expect(cible!.completedAt).not.toBeNull();
    const temps = await p.db.select().from(t.playTime).where(eq(t.playTime.studentId, m.ana));
    expect(temps.reduce((n, x) => n + x.minutes, 0)).toBeGreaterThan(0);
  });

  it("huit envois en même temps ne comptent qu'une fois", async () => {
    const j = vieillir(m.ana, (await paquet(ana)).jeux[0]!, HEURE);
    const avant = await briques(m.ana);
    const { envoi, points } = jouee(j);
    const r = await Promise.all(Array.from({ length: 8 }, () => ana.copie().action(envoyerHors, envoi)));
    expect(r.map((x) => ok<{ etat: string }>(x).etat).sort()).toEqual(["comptee", ...Array(7).fill("deja")]);
    expect((await briques(m.ana)) - avant).toBe(briquesDe(points));
  });

  it("jamais sous le nom d'un autre, ni avec un billet modifié", async () => {
    const j = vieillir(m.ana, (await paquet(ana)).jeux[0]!, HEURE);
    const { envoi } = jouee(j);
    const avant = await briques(m.ben);
    expect(ok(await ben.action(envoyerHors, envoi))).toEqual({ etat: "refusee", briques: 0 });
    const b = JSON.parse(Buffer.from(j.billet, "base64url").toString()) as object;
    const faux = Buffer.from(JSON.stringify({ ...b, d: null })).toString("base64url");
    expect(ok(await ana.action(envoyerHors, { ...envoi, billet: faux }))).toEqual({ etat: "refusee", briques: 0 });
    expect(await partie(j.partie)).toBeUndefined();
    expect(await briques(m.ben)).toBe(avant);
    // Le billet n'a pas été brûlé : Ana peut encore l'envoyer.
    expect(ok(await ana.action(envoyerHors, envoi))).toMatchObject({ etat: "comptee" });
  });

  it("points ajoutés, gestes inventés, partie coupée ou gestes de trop : rien n'est écrit", async () => {
    const j = vieillir(m.ana, (await paquet(ana)).jeux[0]!, HEURE);
    const { envoi } = jouee(j);
    expect((await ana.action(envoyerHors, { ...envoi, points: 1000 })).reponse?.etat).toBe("invalide");
    expect((await ana.action(envoyerHors, { ...envoi, gestes: [...envoi.gestes].reverse() })).reponse?.etat).toBe("invalide");
    for (const gestes of [envoi.gestes.slice(0, -1), [...envoi.gestes, { ...envoi.gestes[0]!, t: envoi.gestes.at(-1)!.t + 5000 }], [{ g: { gagner: true }, t: 0 }], envoi.gestes.map((x) => ({ ...x, g: { ...(x.g as object), points: 10 } }))])
      expect(ok(await ana.action(envoyerHors, { ...envoi, gestes }))).toEqual({ etat: "refusee", briques: 0 });
    expect(await partie(j.partie)).toBeUndefined();
  });

  it("trop vite, ou plus longue que le temps écoulé : une personne regarde", async () => {
    const [a, b] = (await paquet(ana)).jeux;
    expect(ok(await ana.action(envoyerHors, jouee(vieillir(m.ana, a!, HEURE), 20).envoi))).toMatchObject({ etat: "comptee" });
    expect(await partie(a!.partie)).toMatchObject({ checkStatus: "a_verifier", checkReason: "trop_rapide" });
    // Billet émis à l'instant, partie prétendue d'une minute.
    expect(ok(await ana.action(envoyerHors, jouee(b!, 20_000).envoi))).toMatchObject({ etat: "comptee" });
    expect(await partie(b!.partie)).toMatchObject({ checkStatus: "a_verifier" });
    expect((await partie(b!.partie))!.finishedAt!.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it("un billet de plus de sept jours ne compte plus", async () => {
    const j = vieillir(m.ana, (await paquet(ana)).jeux[0]!, 7 * 24 * HEURE + 60_000);
    expect(ok(await ana.action(envoyerHors, jouee(j).envoi))).toEqual({ etat: "refusee", briques: 0 });
  });

  it("devoir commencé à temps mais arrivé tard : compté en classe. Commencé après la date : compté à la maison", async () => {
    const eleve = { eleveId: m.ana };
    const j = vieillir(m.ana, (await paquet(ana)).jeux[0]!, 24 * HEURE);
    const { envoi } = jouee(j);
    const fermer = (limite: Date) => p.db.update(t.assignments).set({ status: "termine", opensAt: dans(-4), dueAt: limite }).where(eq(t.assignments.id, m.defi));
    await fermer(new Date(Date.now() - 2 * HEURE));
    await avecEleve(m.ana, (tx) => recevoir(tx, eleve, { ...envoi, debut: Date.now() - 3 * HEURE }));
    expect(await partie(j.partie)).toMatchObject({ context: "classe", assignmentId: m.defi });

    await p.db.delete(t.attempts).where(eq(t.attempts.id, j.partie));
    await avecEleve(m.ana, (tx) => recevoir(tx, eleve, { ...envoi, debut: Date.now() - HEURE }));
    expect(await partie(j.partie)).toMatchObject({ context: "maison", classId: null, assignmentId: null, status: "terminee" });
  });

  it("plus aucun essai : la partie n'est pas perdue, mais le devoir ne la reçoit pas", async () => {
    const j = vieillir(m.ana, (await paquet(ana)).jeux[0]!, HEURE);
    await p.db.update(t.assignments).set({ maxAttempts: 1 }).where(eq(t.assignments.id, m.defi));
    await p.db.insert(t.attempts).values({ studentId: m.ana, gameId: m.jeu, gameVersionId: m.version, context: "classe", classId: m.classeA, assignmentId: m.defi, maxPoints: 100, itemCount: 10, status: "abandonnee" });
    expect(ok(await ana.action(envoyerHors, jouee(j).envoi))).toMatchObject({ etat: "comptee" });
    expect(await partie(j.partie)).toMatchObject({ context: "maison", assignmentId: null });
  });
});
