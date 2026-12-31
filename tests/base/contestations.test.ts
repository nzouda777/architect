import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { avecAdulte, avecEleve, avecEquipe, avecSysteme, sansIdentite, t, uuidV7 } from "@/server/db";
import { tournoi } from "../acces/tournois";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";

type Tx = Parameters<Parameters<typeof avecEleve>[1]>[0];
let p: Proprietaire;
let m: Monde;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
});
afterAll(() => p.fermer());

const refus = { cause: { code: "42501" } };
const TEXTE = "Ana joue vite, et souvent.";
const ouvrir = async (plus: Parameters<typeof tournoi>[2] = {}, controle: "refuse" | "ok" = "refuse") => {
  const x = await tournoi(m, { [m.ana]: { checkStatus: controle, checkReason: "score_inhabituel" } }, plus);
  const id = uuidV7();
  await avecAdulte({ userId: m.parentAna, espace: "famille" }, (tx) => tx.insert(t.appeals).values({ id, entryId: x.entree[m.ana]!, openedBy: m.parentAna, reason: TEXTE }));
  return { id, inscription: x.entree[m.ana]! };
};
const trancher = (id: string, accepter: boolean | null, motif = "Durée normale après relecture") => async (tx: Tx) => (await tx.execute<{ r: string }>(sql`select app.trancher_contestation(${id}::uuid, ${accepter}, ${motif}) as r`)).rows[0]!.r;
const admin = <T>(f: (tx: Tx) => Promise<T>) => avecEquipe({ userId: m.admin }, f);
const etat = async (x: { id: string; inscription: string }) => ({
  demande: (await p.db.select({ s: t.appeals.status, par: t.appeals.decidedBy, le: t.appeals.decidedAt }).from(t.appeals).where(eq(t.appeals.id, x.id)))[0]!,
  score: (await p.db.select({ s: t.tournamentEntries.checkStatus, r: t.tournamentEntries.checkReason }).from(t.tournamentEntries).where(eq(t.tournamentEntries.id, x.inscription)))[0]!,
  journal: await p.db.select().from(t.auditLog).where(eq(t.auditLog.targetId, x.id)),
});

describe("trancher une contestation", () => {
  it("accepter pendant le tournoi rend le score ordinaire, avec une ligne au journal sans le texte du parent", async () => {
    const x = await ouvrir();
    expect(await admin((tx) => tx.select({ texte: t.appeals.reason }).from(t.appeals).where(eq(t.appeals.id, x.id)))).toEqual([{ texte: TEXTE }]);
    expect(await admin(trancher(x.id, true))).toBe("fait");
    const e = await etat(x);
    expect(e.demande).toMatchObject({ s: "acceptee", par: m.admin, le: expect.any(Date) });
    expect(e.score).toEqual({ s: "ok", r: null });
    expect(e.journal).toEqual([expect.objectContaining({ actorKind: "equipe", actorId: m.admin, action: "contestation_acceptee", reason: "Durée normale après relecture", targetKind: "contestation", before: { inscription: x.inscription, score: "refuse" }, after: { inscription: x.inscription, score: "ok" } })]);
    expect(JSON.stringify(e.journal)).not.toMatch(/Ana|vite/);
    // Le parent voit la réponse.
    expect(await avecAdulte({ userId: m.parentAna, espace: "famille" }, (tx) => tx.select({ s: t.appeals.status }).from(t.appeals).where(eq(t.appeals.id, x.id)))).toEqual([{ s: "acceptee" }]);
  });

  it("après la fin, accepter valide ; refuser garde le score refusé", async () => {
    const a = await ouvrir({ status: "termine", startsAt: dans(-9), endsAt: dans(-1), finalAt: null });
    expect(await admin(trancher(a.id, true))).toBe("fait");
    expect((await etat(a)).score.s).toBe("valide");
    const b = await ouvrir();
    expect(await admin(trancher(b.id, false))).toBe("fait");
    expect(await etat(b)).toMatchObject({ demande: { s: "refusee" }, score: { s: "refuse" }, journal: [{ action: "contestation_refusee" }] });
  });

  it("deux personnes en même temps : une seule décision, un seul journal", async () => {
    const x = await ouvrir();
    const r = await Promise.all([admin(trancher(x.id, true)), admin(trancher(x.id, false)), admin(trancher(x.id, true))]);
    expect(r.sort()).toEqual(["deja", "deja", "fait"]);
    expect((await etat(x)).journal).toHaveLength(1);
  });

  it("un motif vide ou trop long est renvoyé, rien ne change", async () => {
    const x = await ouvrir();
    for (const motif of ["", "  ab ", "a".repeat(301)]) expect(await admin(trancher(x.id, true, motif))).toBe("motif");
    expect(await admin(trancher(uuidV7(), true))).toBe("refuse");
    expect(await admin(trancher(x.id, null))).toBe("refuse");
    expect(await etat(x)).toMatchObject({ demande: { s: "ouverte" }, score: { s: "refuse" }, journal: [] });
  });

  it("chaque rôle : l'administration seule décide, et personne n'écrit la décision à la main", async () => {
    const x = await ouvrir();
    for (const r of [
      avecEquipe({ userId: m.support }, trancher(x.id, true)), avecEquipe({ userId: m.relecture }, trancher(x.id, true)), avecEquipe({ userId: m.finance }, trancher(x.id, true)), avecAdulte({ userId: m.admin, espace: "famille" }, trancher(x.id, true)),
      avecAdulte({ userId: m.parentAna, espace: "famille" }, trancher(x.id, true)), avecAdulte({ userId: m.anne, espace: "enseignant" }, trancher(x.id, true)), avecEleve(m.ana, trancher(x.id, true)), avecSysteme("essai", trancher(x.id, true)), sansIdentite(trancher(x.id, true)),
    ]) expect(await r).toBe("refuse");
    const ecrire = (tx: Tx) => tx.update(t.appeals).set({ status: "acceptee", decidedAt: new Date() }).where(eq(t.appeals.id, x.id));
    await expect(admin(ecrire)).rejects.toMatchObject(refus);
    await expect(avecAdulte({ userId: m.parentAna, espace: "famille" }, ecrire)).rejects.toMatchObject(refus);
    const lire = (tx: Tx) => tx.select({ id: t.appeals.id }).from(t.appeals).where(eq(t.appeals.id, x.id));
    for (const rien of [avecEquipe({ userId: m.support }, lire), avecAdulte({ userId: m.parentBen, espace: "famille" }, lire), avecAdulte({ userId: m.anne, espace: "enseignant" }, lire), avecEleve(m.ana, lire)]) expect(await rien).toEqual([]);
    expect((await etat(x)).demande.s).toBe("ouverte");
  });
});

describe("autres droits de l'équipe", () => {
  it("écrit une nouvelle à un adulte, jamais à un élève", async () => {
    const id = uuidV7();
    const nouvelle = (plus: object) => (tx: Tx) => tx.insert(t.notifications).values({ kind: "message", title: "Votre jeu est publié", ...plus });
    await avecEquipe({ userId: m.relecture }, nouvelle({ id, userId: m.anne }));
    expect(await avecAdulte({ userId: m.anne, espace: "enseignant" }, (tx) => tx.select({ titre: t.notifications.title }).from(t.notifications).where(eq(t.notifications.id, id)))).toEqual([{ titre: "Votre jeu est publié" }]);
    await expect(admin(nouvelle({ studentId: m.ana }))).rejects.toMatchObject(refus);
    await expect(admin(nouvelle({ userId: m.anne, kind: "defi" }))).rejects.toMatchObject(refus);
    await expect(avecEquipe({ userId: m.finance }, nouvelle({ userId: m.anne }))).rejects.toMatchObject(refus);
    await expect(avecAdulte({ userId: m.parentAna, espace: "famille" }, nouvelle({ userId: m.anne }))).rejects.toMatchObject(refus);
  });

  it("écrit déjà ses propres tâches de l'IA avec la règle « soi », jamais celles d'une autre personne", async () => {
    const id = uuidV7();
    await avecEquipe({ userId: m.relecture }, (tx) => tx.insert(t.aiJobs).values({ id, userId: m.relecture, kind: "ligne" }));
    await avecEquipe({ userId: m.relecture }, (tx) => tx.update(t.aiJobs).set({ status: "pret" }).where(eq(t.aiJobs.id, id)));
    await admin((tx) => tx.update(t.aiJobs).set({ status: "echec" }).where(eq(t.aiJobs.id, id)));
    expect((await p.db.select({ s: t.aiJobs.status }).from(t.aiJobs).where(eq(t.aiJobs.id, id)))[0]!.s).toBe("pret");
    await expect(admin((tx) => tx.insert(t.aiJobs).values({ userId: m.anne, kind: "ligne" }))).rejects.toMatchObject(refus);
  });

  it("réserve un modèle à une année valable, et un défi garde sa difficulté", async () => {
    await admin((tx) => tx.update(t.gameTemplates).set({ onlyGrade: 5 }).where(eq(t.gameTemplates.slug, "frise")));
    expect((await p.db.select({ a: t.gameTemplates.onlyGrade }).from(t.gameTemplates).where(eq(t.gameTemplates.slug, "frise")))[0]!.a).toBe(5);
    await expect(admin((tx) => tx.update(t.gameTemplates).set({ onlyGrade: 7 }).where(eq(t.gameTemplates.slug, "frise")))).rejects.toMatchObject({ cause: { code: "23514" } });
    expect((await p.db.select({ d: t.assignments.difficulty }).from(t.assignments).where(eq(t.assignments.id, m.defi)))[0]!.d).toBe("meme");
  });
});
