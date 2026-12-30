import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ajouterEleves, compterAuTableau, corrigerTravail, donnerAdapte, donnerDefi, imprimerCartes, lancerTournoi, lireEleves, noterEleve, relancerDefi, restaurerDefi, supprimerDefi } from "@/server/actions/prof-a";
import { avecAdulte, t, uuidV7 } from "@/server/db";
import { mesClasses, monDefi, type Qui } from "@/server/prof-a/commun";
import { travail } from "@/server/prof-a/correction";
import { avancerDefis, jeuxPrets, listeDefis } from "@/server/prof-a/defis";
import { cartes } from "@/server/prof-a/eleves";
import { fiche, suivi } from "@/server/prof-a/suivi";
import { chargerTableau } from "@/server/prof-a/tableau";
import { accueil } from "@/server/prof-a/accueil";
import { vueClasse } from "@/server/prof-a/classe";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte } from "./sessions";
import type { Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let anne: Visiteur;
const jour = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const comme = <T>(qui: "anne" | "bruno", faire: Parameters<typeof avecAdulte<T>>[1]) => avecAdulte({ userId: m[qui], espace: "enseignant" }, faire);
const q = (qui: "anne" | "bruno"): Qui => ({ userId: m[qui], nom: qui });
const donnees = <D>(r: { reponse: { etat: string; donnees?: D } | null }) => (r.reponse?.etat === "ok" ? r.reponse.donnees : r.reponse) as never;
const voulu = (plus: object = {}) => ({ classe: m.classeA, jeu: m.jeu, pour: "classe", groupe: "", eleves: "[]", ouvre: jour(1), rendre: jour(5), troisEssais: "oui", lecon: "", rappel: "oui", ...plus });
const notifs = (eleve: string) => p.db.select().from(t.notifications).where(eq(t.notifications.studentId, eleve));

beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  await p.db.update(t.games).set({ skillSlug: m.notion }).where(eq(t.games.id, m.jeu));
  await p.db.insert(t.gameItems).values([
    { id: uuidV7(), gameVersionId: m.version, position: 1, prompt: "Quel arbre perd ses aiguilles ?", answer: "Le mélèze", choices: ["Le sapin", "Le mélèze"] },
    { id: uuidV7(), gameVersionId: m.version, position: 2, prompt: "CASTOR", answer: "CASTOR" },
  ]);
  anne = await adulteConnecte(m.courriel("anne"));
});
afterAll(() => p.fermer());

describe("rien de la maison, rien sans l'accord de partage", () => {
  it("suivi, fiche et classe ne comptent que l'activité en classe", async () => {
    await comme("anne", async (tx) => {
      const classes = await mesClasses(tx, q("anne"));
      const s = await suivi(tx, classes[0]!, classes, new Date());
      const ana = s.eleves.find((e) => e.id === m.ana)!;
      expect(ana.notes).toEqual([46]);
      expect(ana.jeux).toHaveLength(1);
      // Sans les identifiants, tirés au hasard : l'un d'eux peut contenir « 90 ».
      const propre = JSON.stringify(s).replace(/[0-9a-f]{8}-[0-9a-f-]{27}|notion-[0-9a-f]+/g, "");
      expect(propre).not.toContain("90");
      const cleo = s.eleves.find((e) => e.id === m.cleo)!;
      expect(cleo).toMatchObject({ partage: false, jeux: [], notes: [null], activite: null });
      expect((await fiche(tx, q("anne"), m.ana, classes, new Date()))!.notions).toMatchObject([{ score: 46 }]);
      expect((await fiche(tx, q("anne"), m.cleo, classes, new Date()))!).toMatchObject({ partage: false, notions: [] });
      const vue = await vueClasse(tx, q("anne"), classes[0]!, new Date());
      expect(vue.tableau.find((l) => l.id === m.cleo)!.suite).toEqual({ cle: "partageRefuse" });
    });
  });
  it("la note privée n'est lue que par son auteur, même dans une classe partagée", async () => {
    await anne.action(noterEleve, { eleve: m.ana, note: "Note d'Anne" });
    await p.db.insert(t.classTeachers).values({ classId: m.classeA, userId: m.bruno });
    const lire = (qui: "anne" | "bruno") => comme(qui, async (tx) => (await fiche(tx, q(qui), m.ana, await mesClasses(tx, q(qui)), new Date()))!.note);
    expect(await lire("anne")).toBe("Note d'Anne");
    expect(await lire("bruno")).toBe("");
    await p.db.delete(t.classTeachers).where(and(eq(t.classTeachers.classId, m.classeA), eq(t.classTeachers.userId, m.bruno)));
  });
});

describe("défis", () => {
  it("refuse un élève d'une autre classe, une date passée et un ordre impossible", async () => {
    expect(donnees(await anne.action(donnerDefi, voulu({ pour: "eleves", eleves: JSON.stringify([m.ben]) })))).toMatchObject({ etat: "faux", champs: { eleves: "erreurEleves" } });
    expect((await anne.action(donnerDefi, voulu({ rendre: jour(-2) }))).reponse).toMatchObject({ etat: "invalide", champs: { rendre: "erreurPasse" } });
    expect((await anne.action(donnerDefi, voulu({ ouvre: jour(6) }))).reponse).toMatchObject({ etat: "invalide", champs: { rendre: "erreurOrdre" } });
    expect((await anne.action(donnerDefi, voulu({ ouvre: "bientôt" }))).reponse).toMatchObject({ etat: "invalide", champs: { ouvre: "erreurOuvre" } });
    expect((await anne.action(donnerDefi, voulu({ rendre: "bientôt" }))).reponse).toMatchObject({ etat: "invalide", champs: { rendre: "erreurRendre" } });
  });
  it("programme, ouvre à l'heure, prévient une seule fois, et garde les essais choisis", async () => {
    const r = await anne.action(donnerDefi, voulu());
    const id = /defis\/([\w-]+)\/donne/.exec(r.vers ?? "")![1]!;
    const lire = async () => (await p.db.select().from(t.assignments).where(eq(t.assignments.id, id)))[0]!;
    expect(await lire()).toMatchObject({ status: "programme", maxAttempts: 3 });
    expect(await notifs(m.ana)).toHaveLength(0);
    await avancerDefis(dans(2));
    await avancerDefis(dans(2));
    expect((await lire()).status).toBe("ouvert");
    expect((await notifs(m.ana)).filter((n) => n.targetId === id)).toHaveLength(1);
    expect((await notifs(m.ana))[0]!.title).not.toMatch(/Ana/);
    // Le titre donné par l'enseignant suit le jeu : la sous-requête vise bien la table du dehors.
    expect((await comme("anne", (tx) => jeuxPrets(tx, q("anne"), 4))).find((j) => j.id === m.jeu)!.titre).toBe((await lire()).title);
  });
  it("un exercice adapté est un vrai défi, et deux gestes n'en donnent qu'un", async () => {
    const un = donnees(await anne.action(donnerAdapte, { classe: m.classeA, notion: m.notion })) as { etat: string; defi: string; eleves: number };
    expect(un).toMatchObject({ etat: "donne", eleves: 1 });
    expect((await p.db.select().from(t.assignmentTargets).where(eq(t.assignmentTargets.assignmentId, un.defi))).map((x) => x.studentId)).toEqual([m.ana]);
    expect(donnees(await anne.action(donnerAdapte, { classe: m.classeA, notion: m.notion }))).toMatchObject({ etat: "deja", defi: un.defi });
  });
  it("relance une fois par jour, seulement ceux qui n'ont pas fini", async () => {
    expect(donnees(await anne.action(relancerDefi, { defi: m.defi }))).toEqual({ envoyes: 2 });
    expect(donnees(await anne.action(relancerDefi, { defi: m.defi }))).toEqual({ envoyes: 0 });
  });
  it("supprime puis annule, sans perdre une cible", async () => {
    const nombre = async () => (await p.db.select().from(t.assignmentTargets).where(eq(t.assignmentTargets.assignmentId, m.defi))).length;
    const avant = await nombre();
    await anne.action(supprimerDefi, { defi: m.defi });
    expect(await comme("anne", (tx) => monDefi(tx, m.defi, q("anne")))).toBe(false);
    expect(donnees(await anne.action(restaurerDefi, { defi: m.defi }))).toEqual({ remis: true });
    expect(await nombre()).toBe(avant);
  });
  it("la liste et l'accueil se lisent, tournoi compris", async () => {
    expect(donnees(await anne.action(lancerTournoi, { classe: m.classeA, jeu: m.jeu, debut: jour(2), fin: jour(6), affichage: "aucun" }))).toEqual({ etat: "personne" });
    await p.db.insert(t.consents).values({ studentId: m.cleo, scope: "tournois", granted: true, versionId: (await p.db.select().from(t.consents).where(eq(t.consents.studentId, m.cleo)))[0]!.versionId, signerName: "Parent" });
    expect((await anne.action(lancerTournoi, { classe: m.classeA, jeu: m.jeu, debut: jour(2), fin: jour(6), affichage: "aucun" })).vers).toBe("/enseignant/defis");
    const entrees = await p.db.select({ pseudo: t.tournamentEntries.pseudo }).from(t.tournamentEntries).where(eq(t.tournamentEntries.studentId, m.cleo));
    expect(entrees).toHaveLength(1);
    expect(entrees[0]!.pseudo).not.toMatch(/Cl/);
    await comme("anne", async (tx) => {
      const classes = await mesClasses(tx, q("anne"));
      expect(JSON.stringify(await listeDefis(tx, q("anne"), classes, new Date()))).toContain('"participants":2');
      expect((await accueil(tx, q("anne"), classes, new Date())).defis!.length).toBeGreaterThan(0);
    });
  });
});

describe("élèves et cartes", () => {
  it("vérifie avant d'écrire, et n'écrit que prénom, initiale et année", async () => {
    const compter = async () => (await p.db.select().from(t.enrollments).where(eq(t.enrollments.classId, m.classeA))).length;
    const avant = await compter();
    const lue = donnees(await anne.action(lireEleves, { classe: m.classeA, methode: "liste", texte: "Aïcha Bergeron\nAna K.\n1234", annee: "" }));
    expect(JSON.stringify(lue)).toContain('"B."');
    expect(JSON.stringify(lue)).not.toContain("Bergeron");
    expect(await compter()).toBe(avant);
    const r = await anne.action(ajouterEleves, { classe: m.classeA, eleves: JSON.stringify([{ prenom: "Aïcha", initiale: "B.", annee: 4 }, { prenom: "<b>", initiale: "", annee: 4 }]) });
    expect(r.vers).toContain("/cartes");
    expect(await compter()).toBe(avant + 1);
  });
  it("garde l'empreinte seulement, et une nouvelle carte annule l'ancienne", async () => {
    const lire = async () => (await p.db.select().from(t.studentCredentials).where(eq(t.studentCredentials.studentId, m.ana)))[0]!.cardHash;
    const un = donnees(await anne.action(imprimerCartes, { classe: m.classeA, eleve: m.ana, remplacer: "oui" })) as { cartes: { texte: string }[] };
    const hash = await lire();
    expect(un.cartes).toHaveLength(1);
    expect(un.cartes[0]!.texte.length).toBeGreaterThan(40);
    expect(un.cartes[0]!.texte).not.toContain(hash!);
    await anne.action(imprimerCartes, { classe: m.classeA, eleve: m.ana, remplacer: "oui" });
    expect(await lire()).not.toBe(hash);
    // Un élève d'une autre classe n'apparaît pas, même avec son identifiant.
    expect(await comme("anne", (tx) => cartes(tx, { id: m.classeA, nom: "4e A" }, m.ben))).toBeNull();
    expect(donnees(await anne.action(imprimerCartes, { classe: m.classeA, eleve: m.ben, remplacer: "oui" }))).toEqual({ cartes: [] });
  });
});

describe("tableau et correction", () => {
  it("reprend la partie où elle s'est arrêtée, sans nom d'élève", async () => {
    const vue = (await comme("anne", (tx) => chargerTableau(tx, q("anne"), m.defi)))!;
    // « CASTOR » à retrouver tel quel n'est pas une question.
    expect(vue.questions).toMatchObject([{ texte: "Quel arbre perd ses aiguilles ?", choix: ["Le sapin", "Le mélèze"], reponse: "le mélèze" }]);
    const { partie } = donnees(await anne.action(compterAuTableau, { partie: m.defi, question: 0, estimation: "moitie", terminer: false })) as { partie: string };
    expect(Object.values((await comme("anne", (tx) => chargerTableau(tx, q("anne"), m.defi)))!.estimations)).toEqual(["moitie"]);
    await anne.action(compterAuTableau, { partie, question: 0, estimation: "", terminer: true });
    expect((await comme("anne", (tx) => chargerTableau(tx, q("anne"), m.defi)))!.estimations).toEqual({});
  });
  it("montre l'avis de l'IA à l'enseignant seulement, et n'envoie que son mot", async () => {
    const [defi, id] = [uuidV7(), uuidV7()];
    await p.db.insert(t.assignments).values({ id: defi, classId: m.classeA, createdBy: m.anne, title: "Écrire", kind: "texte", status: "ouvert", opensAt: dans(-1), instructions: "Écris." });
    await p.db.insert(t.assignmentTargets).values({ assignmentId: defi, classId: m.classeA, studentId: m.ana, completedAt: new Date() });
    await p.db.insert(t.submissions).values({ id, assignmentId: defi, classId: m.classeA, studentId: m.ana, body: "La forêt." });
    expect((await comme("anne", (tx) => travail(tx, q("anne"), id)))!.suggestion).toBeNull();
    await p.db.insert(t.aiJobs).values({ userId: m.anne, kind: "avis_correction", status: "pret", submissionId: id, result: { avis: "Avis de l'IA" } });
    expect((await comme("anne", (tx) => travail(tx, q("anne"), id)))!.suggestion).toBe("Avis de l'IA");
    expect((await anne.action(corrigerTravail, { travail: id, idees: "", phrases: "bien", mot: "Bravo", geste: "envoyer" })).reponse).toMatchObject({ etat: "invalide", champs: { idees: "avis" } });
    await anne.action(corrigerTravail, { travail: id, idees: "bien", phrases: "bien", mot: "Mon mot", geste: "nouvelle_version" });
    expect(await p.db.select({ mot: t.feedback.message }).from(t.feedback).where(eq(t.feedback.submissionId, id))).toEqual([{ mot: "Mon mot" }]);
    expect((await p.db.select().from(t.assignmentTargets).where(eq(t.assignmentTargets.assignmentId, defi)))[0]!.completedAt).toBeNull();
    // Un second envoi, depuis un autre onglet, ne change rien.
    await anne.action(corrigerTravail, { travail: id, idees: "bien", phrases: "bien", mot: "Autre", geste: "envoyer" });
    expect((await p.db.select().from(t.submissions).where(eq(t.submissions.id, id)))[0]!.status).toBe("a_reprendre");
    expect(JSON.stringify(await notifs(m.ana))).not.toContain("Avis de l'IA");
  });
});
