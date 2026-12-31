import { and, eq, inArray, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { EtatPartie } from "@/jeux/partie";
import { reglesDe } from "@/jeux/regles";
import type { Source } from "@/jeux/moteur";
import { jouer, ouvrir } from "@/server/actions/jeux";
import { contesterScore, direPrete, trouverTournoi } from "@/server/actions/tournoi";
import { avecAdulte, avecEleve, t, uuidV7 } from "@/server/db";
import { lireFinale, lireTitre, lireTournoi } from "@/server/eleve/tournois";
import { cleRefus, lireTournois, refusRecent } from "@/server/fam/tournois";
import { graineFinale } from "@/server/jeux/tournois";
import { suivreLigues } from "@/server/taches/ligues";
import { tournoi } from "../acces/tournois";
import { JOUEURS } from "../aide/joueurs";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte, eleveConnecte } from "./sessions";
import type { Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let ana: Visiteur;
let ben: Visiteur;
let cleo: Visiteur;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  [ana, ben, cleo] = [(await eleveConnecte(m.ana)).v, (await eleveConnecte(m.ben)).v, (await eleveConnecte(m.cleo)).v];
});
/** Les parties gardent leur tournoi : on ne l'efface pas, on le range loin dans le passé. */
const ranger = () => p.db.update(t.tournaments).set({ status: "termine", startsAt: dans(-100), finalAt: dans(-91), endsAt: dans(-90) }).where(like(t.tournaments.name, `%${m.marque}`));
beforeEach(async () => {
  await p.db.delete(t.rateLimits);
  await ranger();
});
afterAll(async () => {
  await ranger();
  await p.fermer();
});

const donnees = <D>(r: { reponse: { etat: string } | null }): D => {
  if (r.reponse?.etat !== "ok") throw new Error(JSON.stringify(r));
  return (r.reponse as unknown as { donnees: D }).donnees;
};
const inscrits = (ligue: string) => p.db.select().from(t.tournamentEntries).where(eq(t.tournamentEntries.leagueId, ligue));
const lire = (eleve: string, id?: string) => avecEleve(eleve, (tx) => lireTournoi(tx, { eleveId: eleve }, id));
const mots = (cle: string) => cle;
const salle = (eleve: string, id: string) => avecEleve(eleve, (tx) => lireFinale(tx, { eleveId: eleve }, id, mots));
type Etat = EtatPartie & { attendre?: number };
async function geste(v: Visiteur, x: Etat, g: unknown): Promise<Etat> {
  for (;;) {
    const r = donnees<Etat>(await v.action(jouer, { partie: x.partie, seq: x.seq, geste: g }));
    if ((r.etat as string) !== "trop_vite") return r;
    await new Promise((s) => setTimeout(s, r.attendre! + 5));
  }
}
/** Le premier bon geste, d'après le contenu lu avec le rôle de migration. */
async function bon(partie: string, ligue: string) {
  const [a] = await p.db.select().from(t.attempts).where(eq(t.attempts.id, partie));
  const lignes = await p.db.select().from(t.gameItems).where(eq(t.gameItems.gameVersionId, a!.gameVersionId)).orderBy(t.gameItems.position);
  const [v] = await p.db.select().from(t.gameVersions).where(eq(t.gameVersions.id, a!.gameVersionId));
  const r = reglesDe("quiz")!;
  const j = r.lire({ contenu: v!.content, lignes: lignes.map((l) => ({ id: l.id, prompt: l.prompt, answer: String(l.answer), ...(l.choices ? { choices: l.choices } : {}), ...(l.explanation ? { explanation: l.explanation } : {}) })) } as Source, graineFinale(ligue))!;
  return JOUEURS.quiz!.juste(j as never, r.debut(j) as never);
}
const enFinale = { finalAt: sql`now() - interval '1 minute'` as unknown as Date };

describe("s'inscrire", () => {
  it("deux onglets n'inscrivent qu'une fois ; un nom de jeu déjà pris reçoit un numéro, et le nom choisi ne change pas", async () => {
    const x = await tournoi(m);
    const pseudo = `Lynx-${m.marque}`;
    await p.db.update(t.students).set({ pseudo }).where(eq(t.students.id, m.ben));
    const r = await Promise.all([ana, ana.copie(), ben, ben.copie()].map((v) => v.action(trouverTournoi)));
    expect(r.map((y) => donnees<{ etat: string }>(y).etat)).toEqual(Array(4).fill("inscrit"));
    const l = await inscrits(x.ligue);
    expect(l.map((e) => e.studentId).sort()).toEqual([m.ana, m.ben].sort());
    expect(new Set(l.map((e) => e.pseudo)).size).toBe(2);
    for (const e of l) expect(e.pseudo).toMatch(new RegExp(`^${pseudo}(-\\d+)?$`));
    const eleves = await p.db.select({ id: t.students.id, pseudo: t.students.pseudo }).from(t.students).where(eq(t.students.schoolId, m.ecole));
    for (const id of [m.ana, m.ben]) expect(eleves.find((e) => e.id === id)!.pseudo).toBe(pseudo);
    await p.db.update(t.students).set({ pseudo: `Ours-${m.marque}` }).where(eq(t.students.id, m.ben));
  });

  it("sans accord : même écran et même réponse que sans tournoi, et rien n'est écrit", async () => {
    await p.db.update(t.students).set({ pseudo: `Renard-${m.marque}` }).where(eq(t.students.id, m.cleo));
    const sans = await lire(m.cleo);
    const x = await tournoi(m);
    expect(await lire(m.cleo)).toEqual(sans);
    expect(sans.tournoi).toBeNull();
    expect(donnees(await cleo.action(trouverTournoi))).toEqual({ etat: "rien" });
    expect(await inscrits(x.ligue)).toEqual([]);
    // Et une partie de tournoi forcée par l'adresse ne s'ouvre pas.
    expect(donnees<Etat>(await cleo.action(ouvrir, { modele: "quiz", tournoi: x.id })).etat).toBe("absent");
  });

  it("un nom de jeu qui contient le prénom, ou absent, se choisit d'abord", async () => {
    const x = await tournoi(m);
    for (const pseudo of ["ANA-12", null]) {
      await p.db.update(t.students).set({ pseudo }).where(eq(t.students.id, m.ana));
      expect(donnees(await ana.action(trouverTournoi))).toEqual({ etat: "nom" });
    }
    await p.db.update(t.students).set({ pseudo: `Lynx-${m.marque}` }).where(eq(t.students.id, m.ana));
    expect(await inscrits(x.ligue)).toEqual([]);
  });

  it("un accord retiré après l'inscription ferme les parties de tournoi", async () => {
    const x = await tournoi(m, { [m.ben]: {} });
    const accord = async (granted: boolean) => {
      const [v] = await p.db.select({ id: t.consents.versionId }).from(t.consents).where(eq(t.consents.studentId, m.ben)).limit(1);
      await p.db.insert(t.consents).values({ studentId: m.ben, scope: "tournois", granted, versionId: v!.id, signerName: "Parent" });
    };
    await accord(false);
    expect(donnees<Etat>(await ben.action(ouvrir, { modele: "quiz", tournoi: x.id })).etat).toBe("ferme");
    await accord(true);
    expect(donnees<Etat>(await ben.action(ouvrir, { modele: "quiz", tournoi: x.id })).etat).toBe("en_cours");
  });
});

describe("classement", () => {
  it("par nom de jeu seulement, sans rang au-delà des premiers, et sans le tournoi d'un autre", async () => {
    const x = await tournoi(m, { [m.ana]: { pseudo: "Comète" }, [m.ben]: { pseudo: "Érable" } });
    const [g] = await p.db.select({ jeu: t.tournaments.gameId }).from(t.tournaments).where(eq(t.tournaments.id, x.id));
    const [v] = await p.db.select({ id: t.gameVersions.id }).from(t.gameVersions).where(eq(t.gameVersions.gameId, g!.jeu)).limit(1);
    const partie = (studentId: string, points: number) => p.db.insert(t.attempts).values({ studentId, gameId: g!.jeu, gameVersionId: v!.id, context: "tournoi", tournamentId: x.id, maxPoints: 100, itemCount: 10, status: "terminee", startedAt: new Date(Date.now() - 60_000), finishedAt: new Date(), points });
    await partie(m.ana, 30);
    await partie(m.ben, 70);
    const d = await lire(m.ana);
    expect(d.tournoi!.classements!.semaine).toEqual([{ rang: 1, pseudo: "Érable", points: 70, moi: false }, { rang: 2, pseudo: "Comète", points: 30, moi: true }]);
    expect(JSON.stringify(d.tournoi)).not.toMatch(new RegExp(`Ben|Ana|${m.ana}|${m.ben}`));
    const autre = await tournoi(m, { [m.ben]: {} });
    expect((await lire(m.ana, autre.id)).tournoi!.id).toBe(x.id);
  });

  it("en classe, l'affichage choisi par l'enseignant : aucun rang, seulement l'ensemble", async () => {
    const x = await tournoi(m, { [m.ana]: {}, [m.cleo]: {} }, { classId: m.classeA, display: "aucun", finalAt: null }).catch(() => null);
    // Cléo n'a pas l'accord : la base refuse son inscription, quel que soit le chemin.
    expect(x).toBeNull();
    const y = await tournoi(m, { [m.ana]: {} }, { classId: m.classeA, display: "aucun", finalAt: null });
    expect((await lire(m.ana, y.id)).tournoi).toMatchObject({ id: y.id, classements: null, ensemble: 0, finale: null });
  });
});

describe("finale", () => {
  it("même grille pour tous, un seul essai même abandonné, aucune explication", async () => {
    const x = await tournoi(m, { [m.ana]: { finalist: true }, [m.ben]: { finalist: true } }, enFinale);
    const lieu = { modele: "quiz", tournoi: x.id, finale: true };
    const [a, b] = (await Promise.all([ana.action(ouvrir, lieu), ben.action(ouvrir, lieu)])).map((r) => donnees<Etat>(r)) as [Etat, Etat];
    expect(a.vue).toEqual(b.vue);
    expect(a.ferme).toBeLessThanOrEqual(5 * 60_000);
    const r = await geste(ana, a, await bon(a.partie, x.ligue));
    expect(r.points).toBeGreaterThan(0);
    expect(Object.keys(r.retour!).sort()).toEqual(["message", "ton"]);
    // Recommencer ne donne pas une deuxième chance : on retrouve la même partie, avec les mêmes points.
    expect(donnees<Etat>(await ana.action(ouvrir, { ...lieu, recommencer: true }))).toMatchObject({ partie: a.partie, points: r.points });
    await p.db.update(t.attempts).set({ status: "abandonnee" }).where(eq(t.attempts.id, b.partie));
    expect(donnees<Etat>(await ben.action(ouvrir, lieu)).etat).toBe("epuise");
    // Le tournoi ordinaire est arrêté pendant la finale.
    expect(donnees<Etat>(await ana.action(ouvrir, { modele: "quiz", tournoi: x.id })).etat).toBe("ferme");
  });

  it("au bout de cinq minutes, le serveur ferme une seule fois, avec les points gagnés", async () => {
    const x = await tournoi(m, { [m.ana]: { finalist: true } }, { finalAt: sql`now() - interval '20 minutes'` as unknown as Date });
    const lieu = { modele: "quiz", tournoi: x.id, finale: true };
    const a = donnees<Etat>(await ana.action(ouvrir, lieu));
    const g = await bon(a.partie, x.ligue);
    const r = await geste(ana, a, g);
    await p.client.query("update attempts set started_at = now() - interval '5 minutes 1 second' where id = $1", [a.partie]);
    const tous = await Promise.all([ana.action(jouer, { partie: a.partie, seq: r.seq, geste: g }), ana.copie().action(jouer, { partie: a.partie, seq: r.seq, geste: g }), ana.copie().action(ouvrir, lieu), ana.copie().action(ouvrir, lieu)]);
    // Selon l'ordre, l'accueil dit « finie » ou « un seul essai » : jamais une nouvelle partie.
    for (const y of tous) expect(["finie", "epuise"]).toContain(donnees<Etat>(y).etat);
    const l = await p.db.select().from(t.attempts).where(eq(t.attempts.tournamentId, x.id));
    expect(l.map((y) => [y.status, y.points])).toEqual([["terminee", r.points]]);
    expect(await p.db.select().from(t.attemptEvents).where(eq(t.attemptEvents.attemptId, a.partie))).toHaveLength(1);
    expect((await p.db.select({ n: t.brickLedger.delta }).from(t.brickLedger).where(eq(t.brickLedger.attemptId, a.partie))).map((y) => y.n)).toEqual([r.points / 5]);
    expect((await salle(m.ana, x.id))!.reel!.etat).toBe("faite");
  });

  it("un non-finaliste regarde sans jouer ; « Je suis là » ne vaut que pour soi", async () => {
    const x = await tournoi(m, { [m.ana]: { finalist: true }, [m.ben]: {} });
    expect(donnees(await ben.action(direPrete, { tournoi: x.id }))).toEqual({ etat: "ferme" });
    expect(donnees(await ana.action(direPrete, { tournoi: x.id }))).toEqual({ etat: "note" });
    expect(await salle(m.ana, x.id)).toMatchObject({ finalistes: 1, presents: 1, reel: { etat: "avant", prete: true, finaliste: true } });
    expect((await salle(m.ben, x.id))!.reel).toMatchObject({ finaliste: false });
    expect(donnees<Etat>(await ben.action(ouvrir, { modele: "quiz", tournoi: x.id, finale: true })).etat).toBe("absent");
    // Avant l'heure, la finale est fermée, même pour un finaliste.
    expect(donnees<Etat>(await ana.action(ouvrir, { modele: "quiz", tournoi: x.id, finale: true })).etat).toBe("ferme");
  });
});

describe("score refusé", () => {
  const demandes = (id: string) => p.db.select().from(t.appeals).where(eq(t.appeals.entryId, id));
  it("l'élève et son parent l'apprennent une fois ; le parent conteste une fois, dans les sept jours", async () => {
    const x = await tournoi(m, { [m.ana]: { checkStatus: "refuse" } });
    const id = x.entree[m.ana]!;
    await suivreLigues(new Date());
    await suivreLigues(new Date());
    const avis = await p.db.select().from(t.notifications).where(like(t.notifications.dedupeKey, `refus:${id}:%`));
    expect(avis.map((a) => a.studentId ?? a.userId).sort()).toEqual([m.ana, m.parentAna].sort());
    expect((await lire(m.ana, x.id)).tournoi).toMatchObject({ refuse: true, jouer: null });
    expect(donnees<Etat>(await ana.action(ouvrir, { modele: "quiz", tournoi: x.id })).etat).toBe("ferme");

    const parent = await adulteConnecte(m.courriel("parentana"), "famille");
    const accueil = () => avecAdulte({ userId: m.parentAna, espace: "famille" } as never, (tx) => refusRecent(tx, m.parentAna, [{ id: m.ana, prenom: "Ana" }]));
    expect(await accueil()).toEqual({ id: m.ana, prenom: "Ana" });
    expect((await parent.action(contesterScore, { inscription: id, motif: "court" })).reponse?.etat).toBe("invalide");
    const demande = { inscription: id, motif: "Elle joue vite, et souvent." };
    const r = await Promise.all([parent.action(contesterScore, demande), parent.copie().action(contesterScore, demande)]);
    expect(r.map((y) => donnees<{ etat: string }>(y).etat).sort()).toEqual(["deja", "envoyee"]);
    expect(await demandes(id)).toHaveLength(1);
    expect(await p.db.select().from(t.supportTickets).where(eq(t.supportTickets.userId, m.parentAna))).toHaveLength(1);
    // Rien de l'enfant dans l'objet de la demande.
    expect((await p.db.select({ s: t.supportTickets.subject }).from(t.supportTickets).where(eq(t.supportTickets.userId, m.parentAna)))[0]!.s).not.toMatch(/Ana/);

    const y = await tournoi(m, { [m.ana]: { checkStatus: "refuse" } });
    await p.db.insert(t.notifications).values({ userId: m.parentAna, kind: "ligue", title: "x", dedupeKey: cleRefus(y.entree[m.ana]!, m.parentAna), createdAt: dans(-7.01) });
    expect(donnees(await parent.action(contesterScore, { ...demande, inscription: y.entree[m.ana] }))).toEqual({ etat: "tard" });
    // Levé par l'équipe : l'avis disparaît. Une clé mal formée n'arrête pas la tâche, et l'avis d'un score encore refusé reste.
    const bancales = ["refus:", "refus:abc:def", `refus:${id}`, `refus:${id.slice(0, -1)}:x`, "refus:zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz:x"];
    await p.db.insert(t.notifications).values(bancales.map((dedupeKey) => ({ userId: m.parentAna, kind: "ligue" as const, title: "x", dedupeKey })));
    await p.db.update(t.tournamentEntries).set({ checkStatus: "valide" }).where(eq(t.tournamentEntries.id, id));
    await suivreLigues(new Date());
    expect(await p.db.select().from(t.notifications).where(inArray(t.notifications.dedupeKey, bancales))).toHaveLength(bancales.length);
    expect(await p.db.select().from(t.notifications).where(like(t.notifications.dedupeKey, `refus:${y.entree[m.ana]}:%`))).toHaveLength(2);
    expect(await p.db.select().from(t.notifications).where(like(t.notifications.dedupeKey, `refus:${id}:%`))).toEqual([]);
  });

  it("une enseignante ne conteste pas à la place du parent, et le parent ne voit que son enfant", async () => {
    const x = await tournoi(m, { [m.ana]: { checkStatus: "refuse" }, [m.ben]: {} }, { classId: m.classeA, finalAt: null }).catch(() => tournoi(m, { [m.ana]: { checkStatus: "refuse" } }, { classId: m.classeA, finalAt: null }));
    const anne = await adulteConnecte(m.courriel("anne"), "famille");
    const r = await anne.action(contesterScore, { inscription: x.entree[m.ana], motif: "Je suis sa maîtresse." });
    expect(r.reponse?.etat === "ok" ? r.reponse.donnees : { etat: "tard" }).toEqual({ etat: "tard" });
    expect(await demandes(x.entree[m.ana]!)).toEqual([]);
    const vus = await avecAdulte({ userId: m.parentBen, espace: "famille" } as never, (tx) => lireTournois(tx, { userId: m.parentBen } as never, m.ana));
    expect(vus).toEqual([]);
  });
});

describe("titre", () => {
  it("n'existe qu'une fois donné, et seulement pour son mois", async () => {
    const lireMien = () => avecEleve(m.ben, (tx) => lireTitre(tx, { eleveId: m.ben }));
    expect(await lireMien()).toBeNull();
    const periode = (d: Date) => new Intl.DateTimeFormat("fr-CA", { month: "long", year: "numeric", timeZone: "America/Toronto" }).format(d);
    await p.db.insert(t.titles).values({ id: uuidV7(), studentId: m.ben, label: "Vieux titre", period: periode(dans(-62)) });
    expect(await lireMien()).toBeNull();
    await p.db.insert(t.titles).values({ id: uuidV7(), studentId: m.ben, label: "Médaille d'or", period: periode(new Date()) });
    expect(await lireMien()).toMatchObject({ titre: "Médaille d'or", bourse: false });
    expect(await p.db.select().from(t.titles).where(and(eq(t.titles.studentId, m.ben)))).toHaveLength(2);
  });
});
