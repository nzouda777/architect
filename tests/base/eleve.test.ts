import { and, eq, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PSEUDOS } from "@/ecrans/eleve/pseudos";
import { ameliorerTexte, chercher, choisirPersonnage, finirLecon, ouvrirNouvelle, regler, rejoindreClasse } from "@/server/actions/eleve";
import { avecAdulte, avecEleve, t, uuidV7, type Tx } from "@/server/db";
import { lireMonde, lirePause, lirePauseParent } from "@/server/eleve/accueil";
import { lireClasses, lireEleve, lireReglagesEleve } from "@/server/eleve/commun";
import { lireBienvenue, lireDefi, lireLecon, lireMesClasses, lireNouvelles, lireProfil, lireRendu, maLecon, monDefi, monTravail } from "@/server/eleve/lectures";
import { momentLocal } from "@/server/temps-de-jeu";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { eleveConnecte } from "./sessions";
import type { Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let v: Visiteur;
let ana: { eleveId: string };
const sous = <T>(eleveId: string, faire: (tx: Tx) => Promise<T>) => avecEleve(eleveId, faire);
const donnees = (r: { reponse: unknown }) => (r.reponse as { donnees?: Record<string, unknown> }).donnees;
const etat = (r: { reponse: unknown }) => (r.reponse as { etat: string }).etat;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  v = (await eleveConnecte(m.ana)).v;
  ana = { eleveId: m.ana };
});
afterAll(() => p.fermer());

describe("personnage", () => {
  it("n'accepte qu'un nom de la liste, ou celui que l'élève a déjà", async () => {
    expect(donnees(await v.action(choisirPersonnage, { style: "2", casque: "bleu", pseudo: "Ana K." }))).toEqual({ etat: "hors_liste" });
    expect((await v.action(choisirPersonnage, { style: "2", casque: "bleu", pseudo: `Lynx-${m.marque}` })).vers).toBe("/eleve");
    expect((await v.action(choisirPersonnage, { style: "3", casque: "sans", pseudo: "Castor-malin" })).vers).toBe("/eleve");
    const [e] = await p.db.select().from(t.students).where(eq(t.students.id, m.ana));
    expect(e).toMatchObject({ pseudo: "Castor-malin", avatar: { style: 3, casque: "sans" }, firstName: "Ana" });
    expect(etat(await v.action(choisirPersonnage, { style: "9", casque: "bleu", pseudo: "Castor-malin" }))).toBe("invalide");
  });
  it("propose des noms sûrs, avec le sien en premier", async () => {
    const b = await sous(m.ana, (tx) => lireBienvenue(tx, ana));
    expect(b).toMatchObject({ deja: true, pseudo: "Castor-malin" });
    expect(b.pseudos).toHaveLength(6);
    expect(new Set(b.pseudos).size).toBe(6);
    for (const x of b.pseudos) expect(PSEUDOS).toContain(x);
  });
});

describe("réglages", () => {
  it("suivent l'élève, et lui seul", async () => {
    const r = { voix: true, lettres: true, contraste: true, calme: true, temps: true, sons: false, taille: "tres_grande" } as const;
    const x = donnees(await v.action(regler, r));
    expect(x?.etat).toBe("enregistre");
    const lu = await sous(m.ana, (tx) => lireReglagesEleve(tx, ana));
    expect(lu).toEqual({ reglages: r, version: x!.version });
    expect((await sous(m.ben, (tx) => lireReglagesEleve(tx, { eleveId: m.ben }))).reglages.lettres).toBe(false);
    // La demande d'un élève sur un autre ne rend rien : la base cache la ligne.
    expect((await sous(m.ben, (tx) => lireReglagesEleve(tx, ana))).version).toBe(0);
  });
});

describe("classes", () => {
  it("montre le défi ouvert, la leçon à lire et le travail corrigé, sans rien des autres", async () => {
    const lecon = uuidV7();
    await p.db.insert(t.lessons).values([
      { id: lecon, ownerId: m.anne, classId: m.classeA, title: "Les arbres", subject: "sciences", status: "visible", minutes: 5, pages: [["Le tronc porte l'arbre."], []] },
      { ownerId: m.anne, classId: m.classeA, title: "Brouillon", subject: "sciences", status: "brouillon" },
      { ownerId: m.bruno, classId: m.classeB, title: "Autre classe", subject: "sciences", status: "visible" },
    ]);
    const c = await sous(m.ana, (tx) => lireMesClasses(tx, ana));
    expect(c.defis).toBe(1);
    expect(c.taches.map((x) => [x.genre, x.titre])).toEqual([["defi", "Trier"], ["lecon", "Les arbres"]]);
    expect(JSON.stringify(c)).not.toMatch(/Cléo|Ben|anne\.|@/);
    expect(await sous(m.ben, (tx) => maLecon(tx, lecon))).toBe(false);
    const l = await sous(m.ana, (tx) => lireLecon(tx, ana, lecon));
    // Une page vide n'est pas montrée.
    expect(l).toMatchObject({ lue: false, jouer: null, pages: [[{ texte: "Le tronc porte l'arbre." }]] });
    expect(etat(await v.action(finirLecon, { lecon }))).toBe("ok");
    expect(etat(await v.action(finirLecon, { lecon }))).toBe("ok");
    expect((await sous(m.ana, (tx) => lireMesClasses(tx, ana))).taches.map((x) => x.genre)).toEqual(["defi"]);
  });
  it("un défi compte ses essais, et se ferme à l'heure dite", async () => {
    expect(await sous(m.ben, (tx) => monDefi(tx, m.defi, { eleveId: m.ben }))).toBe(false);
    const lire = () => sous(m.ana, (tx) => lireDefi(tx, ana, m.defi));
    expect(await lire()).toMatchObject({ titre: "Trier", classe: "4e A", essais: { reste: 3, total: 3 }, ferme: false, ecrit: null });
    await p.db.insert(t.attempts).values({ studentId: m.ana, gameId: m.jeu, gameVersionId: m.version, context: "classe", classId: m.classeA, assignmentId: m.defi, maxPoints: 100, itemCount: 10, status: "terminee", points: 70, startedAt: dans(-0.1), finishedAt: new Date() });
    expect(await lire()).toMatchObject({ essais: { reste: 2, total: 3 }, resultat: { points: 70, sur: 100 } });
    await p.db.update(t.assignments).set({ dueAt: dans(-0.01) }).where(eq(t.assignments.id, m.defi));
    expect((await lire()).ferme).toBe(true);
    await p.db.update(t.assignments).set({ dueAt: dans(3) }).where(eq(t.assignments.id, m.defi));
  });
  it("on y entre avec un code, jamais avec un faux", async () => {
    const zoe = (await eleveConnecte(m.zoe)).v;
    expect(donnees(await zoe.action(rejoindreClasse, { code: "FAUX-0000" }))).toEqual({ etat: "inconnu" });
    expect((await sous(m.zoe, lireClasses))).toEqual([]);
    expect((await sous(m.zoe, (tx) => lireMesClasses(tx, { eleveId: m.zoe }))).taches).toEqual([]);
    expect(donnees(await zoe.action(rejoindreClasse, { code: m.codeA.toLowerCase().replace("-", " ") }))).toEqual({ etat: "entre" });
    expect((await sous(m.zoe, lireClasses)).map((c) => c.nom)).toEqual(["4e A"]);
    await p.db.delete(t.enrollments).where(and(eq(t.enrollments.studentId, m.zoe), eq(t.enrollments.classId, m.classeA)));
    for (let i = 0; i < 12; i++) await zoe.action(rejoindreClasse, { code: `FAUX-${1000 + i}` });
    expect(donnees(await zoe.action(rejoindreClasse, { code: m.codeA }))?.etat).toBe("attends");
  });
});

describe("travail écrit", () => {
  it("se réécrit après une réponse, une fois par réponse, sans effacer l'ancien", async () => {
    const [defi, premier] = [uuidV7(), uuidV7()];
    await p.db.insert(t.assignments).values({ id: defi, classId: m.classeA, createdBy: m.anne, kind: "texte", title: "Écrire", status: "termine", dueAt: dans(-1) });
    await p.db.insert(t.assignmentTargets).values({ assignmentId: defi, classId: m.classeA, studentId: m.ana });
    await p.db.insert(t.submissions).values({ id: premier, assignmentId: defi, classId: m.classeA, studentId: m.ana, body: "Un arbre." });
    const lire = (id: string) => sous(m.ana, (tx) => lireRendu(tx, ana, id));
    expect(await lire(premier)).toMatchObject({ reponse: null, ameliorable: false });
    expect(donnees(await v.action(ameliorerTexte, { travail: premier, texte: "Un grand arbre." }))).toEqual({ etat: "deja" });
    const message = "Bien <img src=x onerror=alert(1)>";
    await p.db.insert(t.feedback).values({ submissionId: premier, authorId: m.anne, ideas: "bien", message });
    // Une réponse pas encore envoyée reste invisible.
    expect((await lire(premier)).reponse).toBeNull();
    await p.db.update(t.feedback).set({ sentAt: new Date() }).where(eq(t.feedback.submissionId, premier));
    expect(await lire(premier)).toMatchObject({ reponse: { message, idees: "bien", phrases: null }, ameliorable: true });
    expect(donnees(await v.action(ameliorerTexte, { travail: premier, texte: " Un arbre. " }))).toEqual({ etat: "pareil" });
    expect(etat(await v.action(ameliorerTexte, { travail: premier, texte: "   " }))).toBe("invalide");
    const r = await Promise.all([1, 2].map((i) => v.action(ameliorerTexte, { travail: premier, texte: `Un grand arbre ${i}.` })));
    expect(r.filter((x) => x.vers?.startsWith("/eleve/travaux/"))).toHaveLength(1);
    const versions = await p.db.select().from(t.submissions).where(eq(t.submissions.assignmentId, defi)).orderBy(t.submissions.version);
    expect(versions.map((x) => [x.version, x.status])).toEqual([[1, "rendu"], [2, "rendu"]]);
    expect(await lire(versions[1]!.id)).toMatchObject({ reponse: { avant: true }, ameliorable: false });
    expect(await sous(m.ben, (tx) => monTravail(tx, premier, { eleveId: m.ben }))).toBe(false);
  });
});

describe("moi, recherche et nouvelles", () => {
  it("le profil ne montre que ses progrès", async () => {
    const x = await sous(m.ana, (tx) => lireProfil(tx, ana));
    expect(x.notions).toEqual([{ nom: "Fractions", taux: 68 }]);
    expect(Object.values(x.badges).some(Boolean)).toBe(false);
    expect((await sous(m.ben, (tx) => lireProfil(tx, { eleveId: m.ben }))).notions).toEqual([]);
  });
  it("la recherche ne rend jamais la leçon d'une autre classe ni le jeu privé d'un enseignant", async () => {
    const x = donnees(await v.action(chercher, { mot: "arbre" })) as { resultats: { titre: string }[] };
    expect(x.resultats.map((r) => r.titre)).toContain("Les arbres");
    expect(x.resultats.map((r) => r.titre)).not.toContain("Autre classe");
    const eau = donnees(await v.action(chercher, { mot: "états eau" })) as { resultats: { id: string }[] };
    expect(eau.resultats.map((r) => r.id)).not.toContain(m.jeu);
    expect(donnees(await v.action(chercher, { mot: "moins" }))).toMatchObject({ compris: "soustraction" });
    expect(donnees(await v.action(chercher, { mot: "% _ '" }))).toMatchObject({ resultats: [] });
  });
  it("ouvrir une nouvelle la marque comme lue et mène à un écran qui existe", async () => {
    const [bonne, perdue] = [uuidV7(), uuidV7()];
    await p.db.insert(t.notifications).values([
      { id: bonne, studentId: m.ana, kind: "defi", title: "Un défi", screen: "ElvDefi", targetId: m.defi },
      { id: perdue, studentId: m.ana, kind: "defi", title: "Un défi retiré", screen: "ElvDefi", targetId: uuidV7() },
    ]);
    expect((await v.action(ouvrirNouvelle, { nouvelle: bonne })).vers).toBe(`/eleve/defis/${m.defi}`);
    expect((await v.action(ouvrirNouvelle, { nouvelle: perdue })).vers).toBe("/eleve/classes");
    expect((await sous(m.ana, (tx) => lireNouvelles(tx, ana))).every((n) => n.lue)).toBe(true);
    expect(await sous(m.ben, (tx) => lireNouvelles(tx, { eleveId: m.ben }))).toEqual([]);
  });
});

describe("îles et pause", () => {
  it("sans limite, les îles et la mission de sa classe", async () => {
    expect(await sous(m.ana, (tx) => lirePause(tx, ana))).toBeNull();
    await p.db.update(t.assignmentTargets).set({ completedAt: null }).where(eq(t.assignmentTargets.studentId, m.ana));
    const x = await sous(m.ana, (tx) => lireMonde(tx, ana));
    // 50 points deux fois et 70 points une fois : 10 + 10 + 14 briques.
    expect(x.joueur).toMatchObject({ prenom: "Ana", niveau: 1, briques: 34 });
    expect(x.reel).toMatchObject({ avance: 34, classe: "4e A", mission: { classe: "4e A", lien: `/eleve/defis/${m.defi}` } });
    expect(await sous(m.zoe, (tx) => lireMonde(tx, { eleveId: m.zoe }))).toMatchObject({ joueur: { niveau: 1, briques: 0 }, reel: { classe: null, mission: null } });
  });
  it("le temps fini ferme les îles, jamais le devoir", async () => {
    // 35 minutes déjà jouées à la maison aujourd'hui, à l'heure de Toronto.
    await p.db.update(t.playTime).set({ day: momentLocal(new Date()).jour }).where(and(eq(t.playTime.studentId, m.ana), isNull(t.playTime.classId)));
    await p.db.insert(t.playLimits).values({ studentId: m.ana, schoolDayMinutes: 30, weekendMinutes: 30, updatedBy: m.parentAna });
    const x = await sous(m.ana, (tx) => lirePause(tx, ana));
    expect(x).toMatchObject({ motif: { cle: "fini", minutes: 30 }, devoir: `/eleve/defis/${m.defi}`, decors: { erable: false } });
    // Le défi reste ouvert et jouable.
    expect(await sous(m.ana, (tx) => lireDefi(tx, ana, m.defi))).toMatchObject({ ferme: false });
    await p.db.delete(t.playLimits).where(eq(t.playLimits.studentId, m.ana));
  });
  it("le parent voit l'écran de son enfant, avec des liens vers son propre espace", async () => {
    const x = await avecAdulte({ userId: m.parentAna, espace: "famille" }, (tx) => lirePauseParent(tx, { id: m.ana, prenom: "Ana" }, 45));
    expect(x).toMatchObject({ motif: { cle: "fini", minutes: 45 }, parent: { prenom: "Ana", bilan: `/famille/enfants/${m.ana}/bilan`, temps: `/famille/enfants/${m.ana}/temps` } });
  });
  it("le bandeau garde un personnage stable tant que l'élève n'a pas choisi", async () => {
    const e = await sous(m.ben, (tx) => lireEleve(tx, { eleveId: m.ben }));
    expect(e).toEqual(await sous(m.ben, (tx) => lireEleve(tx, { eleveId: m.ben })));
    expect((await p.db.select({ n: sql<number>`count(*)::int` }).from(t.studentSettings).where(eq(t.studentSettings.studentId, m.ben)))[0]!.n).toBe(0);
  });
});
