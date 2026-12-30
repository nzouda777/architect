import { and, eq, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as bilanPdf } from "@/app/famille/enfants/[id]/bilan/pdf/route";
import { GET as copieFichier } from "@/app/famille/enfants/[id]/donnees/copie/fichier/route";
import type { QuiAdulte } from "@/server/acces/cadre";
import { ajouterMinutes, ajouterUnEnfant, corrigerEnfant, demanderCopie, ecrireALEnseignant, inviterParent, lireFil, modifierAvis, reglerTemps, signalerConversation, supprimerEnfant } from "@/server/actions/fam";
import { avecAdulte, avecEleve, t, uuidV7 } from "@/server/db";
import { titresJoues } from "@/server/eleve/titres";
import { effacerEcheances, etatCopie } from "@/server/fam/donnees";
import { lireAccueil, lireBilan, lireMessagerie, lireReglages, mesEnfants } from "@/server/fam/lectures";
import { lireTableur } from "@/server/fichiers/tableur";
import { ecrireMessage, lireConversations, lireMessages } from "@/server/messages";
import { decalerJour, lundiDe, peutJouer } from "@/server/temps-de-jeu";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte, eleveConnecte } from "./sessions";
import { courrielsDe, type Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let v: Visiteur;
const parent = (userId: string) => ({ userId, espace: "famille" as const });
const qui = (userId: string, nom: string) => ({ userId, nom, espace: "famille" }) as unknown as QuiAdulte;
const reponse = (r: { reponse: unknown }) => r.reponse as { etat: string; donnees?: Record<string, unknown> };
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  v = await adulteConnecte(m.courriel("parentana"), "famille");
});
afterAll(() => p.fermer());

describe("temps de jeu", () => {
  it("se règle, puis le serveur l'applique", async () => {
    expect((await avecAdulte(parent(m.parentAna), (tx) => lireReglages(tx, m.ana))).nouveau).toBe(true);
    expect(reponse(await v.action(reglerTemps, { eleve: m.ana, ecole: "15", fin: "sans", avant: "07:00", apres: "21:00" })).etat).toBe("ok");
    expect((await avecAdulte(parent(m.parentAna), (tx) => lireReglages(tx, m.ana))).reglages).toEqual({ ecole: "15", fin: "sans", avant: "07:00", apres: "21:00" });
    // Un mercredi d'école, 16 h à Toronto : 35 minutes déjà jouées ce jour-là, pour 15 permises.
    const mercredi = new Date("2027-02-03T21:00:00Z");
    await p.db.insert(t.playTime).values({ studentId: m.ana, day: "2027-02-03", classId: null, activity: "jeu", minutes: 35 });
    expect((await avecEleve(m.ana, (tx) => peutJouer(tx, m.ana, { maintenant: mercredi }))).peut).toBe(false);
    expect((await avecEleve(m.ana, (tx) => peutJouer(tx, m.ana, { maintenant: mercredi, devoir: true }))).peut).toBe(true);
  });
  it("refuse une durée hors des choix", async () => {
    expect(reponse(await v.action(reglerTemps, { eleve: m.ana, ecole: "600", fin: "60", avant: "07:00", apres: "21:00" })).etat).toBe("invalide");
  });
  it("ajoute dix minutes, soixante au plus, et repart de zéro le lendemain", async () => {
    for (let i = 1; i <= 6; i++) expect(reponse(await v.action(ajouterMinutes, { eleve: m.ana })).donnees).toEqual({ etat: "ajoute", minutes: i * 10 });
    expect(reponse(await v.action(ajouterMinutes, { eleve: m.ana })).donnees).toEqual({ etat: "maximum" });
    await p.db.update(t.playLimits).set({ bonusOn: "2026-01-01" }).where(eq(t.playLimits.studentId, m.ana));
    expect(reponse(await v.action(ajouterMinutes, { eleve: m.ana })).donnees).toEqual({ etat: "ajoute", minutes: 10 });
    expect((await avecAdulte(parent(m.parentAna), (tx) => lireReglages(tx, m.ana))).reglages.ecole).toBe("15");
  });
});

describe("messages", () => {
  it("vont du parent à l'enseignante de son enfant, et reviennent", async () => {
    const texte = "Bonjour <b>Anne</b>\nMerci";
    const avant = courrielsDe(m.courriel("anne")).length;
    expect(reponse(await v.action(ecrireALEnseignant, { eleve: m.ana, classe: m.classeA, enseignant: m.anne, texte })).donnees).toEqual({ etat: "envoye" });
    expect(reponse(await v.action(ecrireALEnseignant, { eleve: m.ana, classe: m.classeA, enseignant: m.anne, texte: "Encore" })).donnees).toEqual({ etat: "envoye" });
    // Un seul avis tant que rien n'est lu, sans nom d'élève ni texte.
    const avis = courrielsDe(m.courriel("anne")).slice(avant);
    expect(avis.length).toBe(1);
    expect(avis[0]!.texte).not.toMatch(/Ana|Merci/);
    const enseignant = { userId: m.anne, espace: "enseignant" as const };
    await avecAdulte(enseignant, async (tx) => {
      const [c] = await lireConversations(tx, "enseignant", m.anne);
      expect(c).toMatchObject({ prenom: "Ana", nonLus: 2, ouverte: true });
      expect((await lireMessages(tx, c!, m.anne)).map((x) => x.texte)).toEqual([texte, "Encore"]);
      expect((await ecrireMessage(tx, c!, "enseignant", m.anne, "Bonjour !")).etat).toBe("envoye");
    });
    const d = await avecAdulte(parent(m.parentAna), (tx) => lireMessagerie(tx, qui(m.parentAna, "Parent Ana")));
    expect(d.conversations).toHaveLength(1);
    expect(d.ouverte!.messages.map((x) => x.deMoi)).toEqual([true, true, false]);
    expect((await avecAdulte(parent(m.parentAna), (tx) => lireAccueil(tx, qui(m.parentAna, "Parent Ana")))).message).toMatchObject({ reponse: true });
    await v.action(lireFil, { fil: d.ouverte!.fil });
    expect((await avecAdulte(parent(m.parentAna), (tx) => lireConversations(tx, "famille", m.parentAna)))[0]!.nonLus).toBe(0);
  });
  it("ne vont jamais à un autre enseignant, ni dans la classe d'un autre", async () => {
    expect(reponse(await v.action(ecrireALEnseignant, { eleve: m.ana, classe: m.classeB, enseignant: m.bruno, texte: "Bonjour" })).donnees).toEqual({ etat: "impossible" });
    expect(reponse(await v.action(ecrireALEnseignant, { eleve: m.ana, classe: m.classeA, enseignant: m.bruno, texte: "Bonjour" })).donnees).toEqual({ etat: "impossible" });
    expect(reponse(await v.action(ecrireALEnseignant, { eleve: m.ana, classe: m.classeA, enseignant: m.anne, texte: "  \u200b " })).etat).toBe("invalide");
  });
  it("se signalent une seule fois", async () => {
    const fil = (await avecAdulte(parent(m.parentAna), (tx) => lireConversations(tx, "famille", m.parentAna)))[0]!.id;
    expect(reponse(await v.action(signalerConversation, { fil, raison: "Ce ton m'inquiète" })).donnees).toEqual({ etat: "signale" });
    expect(reponse(await v.action(signalerConversation, { fil, raison: "Encore" })).donnees).toEqual({ etat: "deja" });
  });
  it("se ferment quand l'enfant quitte la classe", async () => {
    await p.db.update(t.enrollments).set({ leftAt: new Date() }).where(eq(t.enrollments.studentId, m.ana));
    const d = await avecAdulte(parent(m.parentAna), (tx) => lireMessagerie(tx, qui(m.parentAna, "Parent Ana")));
    expect(d.ouverte!.active).toBe(false);
    expect(d.ouverte!.messages).toHaveLength(3);
    expect(reponse(await v.action(ecrireALEnseignant, { eleve: m.ana, classe: m.classeA, enseignant: m.anne, texte: "Bonjour" })).donnees).toEqual({ etat: "impossible" });
    await p.db.update(t.enrollments).set({ leftAt: null }).where(eq(t.enrollments.studentId, m.ana));
  });
});

describe("bilan", () => {
  it("compte la semaine, à la maison et en classe, et sort en PDF", async () => {
    const lundi = decalerJour(lundiDe(new Date()), -7);
    await p.db.insert(t.playTime).values([{ studentId: m.ana, day: lundi, classId: null, activity: "jeu", minutes: 12 }, { studentId: m.ana, day: lundi, classId: m.classeA, activity: "jeu", minutes: 8 }, { studentId: m.ana, day: decalerJour(lundi, 5), classId: null, activity: "jeu", minutes: 9 }]);
    await p.db.insert(t.weeklyReports).values({ studentId: m.ana, weekStart: lundi, goodDetail: "Elle lit bien.", hardSkill: m.notion, hardDetail: "Elle additionne le bas.", familyActivity: "Coupez une pomme.", challengesDone: 0, challengesTotal: 0, sentAt: new Date() });
    const b = await avecAdulte(parent(m.parentAna), (tx) => lireBilan(tx, m.ana));
    expect(b!.jours.map((j) => j.minutes)).toEqual([20, 0, 0, 0, 0, 9, 0]);
    expect(b!.resiste).toMatchObject({ texte: "Les fractions. Elle additionne le bas.", taux: 68 });
    const r = await v.route(bilanPdf, { params: { id: m.ana } });
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toContain("no-store");
    expect(Buffer.from(await r.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
  });
});

describe("titre d'un jeu joué", () => {
  it("se lit même si le jeu est privé, et rien d'autre du jeu", async () => {
    const prive = uuidV7();
    const version = uuidV7();
    const jamais = uuidV7();
    await p.db.insert(t.games).values([prive, jamais].map((id, i) => ({ id, ownerId: m.anne, templateSlug: m.modele, title: i ? "Jamais joué" : "Le secret d'Anne", subject: "sciences" as const, status: "pret" as const })));
    await p.db.insert(t.gameVersions).values({ id: version, gameId: prive, version: 1, validatedBy: m.anne, validatedAt: new Date() });
    await p.db.insert(t.attempts).values({ gameId: prive, gameVersionId: version, studentId: m.ana, context: "classe", classId: m.classeA, maxPoints: 100, itemCount: 10, status: "terminee", startedAt: dans(-0.1), finishedAt: new Date(), points: 50 });
    const vus = [
      await avecAdulte(parent(m.parentAna), async (tx) => ({ titres: await titresJoues(tx, m.ana), jeux: await tx.select().from(t.games).where(eq(t.games.id, prive)) })),
      await avecEleve(m.ana, async (tx) => ({ titres: await titresJoues(tx, m.ana), jeux: await tx.select().from(t.games).where(eq(t.games.id, prive)) })),
    ];
    for (const x of vus) {
      expect(x.titres.get(prive)).toBe("Le secret d'Anne");
      expect(x.titres.has(jamais)).toBe(false);
      expect(x.jeux).toEqual([]);
    }
    // Un autre parent, un autre élève et une enseignante n'apprennent rien par ce chemin.
    expect((await avecAdulte(parent(m.parentBen), (tx) => titresJoues(tx, m.ana))).size).toBe(0);
    expect((await avecEleve(m.ben, (tx) => titresJoues(tx, m.ana))).size).toBe(0);
    expect((await avecAdulte({ userId: m.anne, espace: "enseignant" }, (tx) => titresJoues(tx, m.ana))).size).toBe(0);
  });
});

describe("copie des données", () => {
  it("se demande, se télécharge par ce parent seulement, puis se referme", async () => {
    expect((await v.route(copieFichier, { params: { id: m.ana } })).status).toBe(404);
    expect((await v.action(demanderCopie, { eleve: m.ana })).vers).toBe(`/famille/enfants/${m.ana}/donnees/copie`);
    const c = courrielsDe(m.courriel("parentana")).at(-1)!;
    expect(c.texte).toContain(`/famille/enfants/${m.ana}/donnees/copie`);
    expect(c.texte).not.toMatch(/\bAna\b/);
    const r = await v.route(copieFichier, { params: { id: m.ana } });
    expect(r.status).toBe(200);
    const l = lireTableur(Buffer.from(await r.arrayBuffer()));
    expect(l.ok && l.lignes.some((x) => x.cellules.includes("Ana"))).toBe(true);
    // Un deuxième clic ne fait pas une deuxième demande.
    await v.action(demanderCopie, { eleve: m.ana });
    expect((await p.db.select().from(t.dataRequests).where(eq(t.dataRequests.studentId, m.ana))).length).toBe(1);
    // L'autre parent du même enfant doit faire sa propre demande.
    await p.db.insert(t.guardianships).values({ userId: m.parentBen, studentId: m.ana, isPrimary: false });
    const w = await adulteConnecte(m.courriel("parentben"), "famille");
    expect((await w.route(copieFichier, { params: { id: m.ana } })).status).toBe(404);
    await p.db.delete(t.guardianships).where(and(eq(t.guardianships.userId, m.parentBen), eq(t.guardianships.studentId, m.ana)));
    await p.db.update(t.dataRequests).set({ createdAt: dans(-9), dueAt: dans(20), doneAt: dans(-8) }).where(eq(t.dataRequests.studentId, m.ana));
    expect((await v.route(copieFichier, { params: { id: m.ana } })).status).toBe(404);
    expect(await avecAdulte(parent(m.parentAna), (tx) => etatCopie(tx, m.ana, m.parentAna))).toEqual({ etat: "aucune" });
  });
});

describe("enfants", () => {
  it("se corrigent, sans jamais garder un nom de famille", async () => {
    expect(reponse(await v.action(corrigerEnfant, { eleve: m.ana, prenom: "Ana", initiale: "Keïta", annee: "4" })).etat).toBe("invalide");
    expect((await v.action(corrigerEnfant, { eleve: m.ana, prenom: "Anna", initiale: "ke", annee: "5" })).vers).toBe(`/famille/enfants/${m.ana}/donnees`);
    expect((await p.db.select().from(t.students).where(eq(t.students.id, m.ana)))[0]).toMatchObject({ firstName: "Anna", lastInitial: "Ke.", grade: 5 });
  });
  it("sont trois au plus, même en deux envois", async () => {
    expect(reponse(await v.action(ajouterUnEnfant, { prenom: "Léo", annee: "2", code: "FAUX-0000" })).donnees).toEqual({ etat: "code_inconnu" });
    expect((await v.action(ajouterUnEnfant, { prenom: "Léo", annee: "2", code: "" })).vers).toBe("/accord/demande");
    const deux = await Promise.all([v.action(ajouterUnEnfant, { prenom: "Mia", annee: "1" }), v.action(ajouterUnEnfant, { prenom: "Noé", annee: "1" })]);
    expect(deux.map((r) => r.vers ?? reponse(r).donnees?.etat).sort()).toEqual(["/accord/demande", "complet"]);
    expect(await avecAdulte(parent(m.parentAna), (tx) => mesEnfants(tx, m.parentAna))).toHaveLength(3);
  });
  it("s'ouvrent à un autre parent par une invitation à son adresse", async () => {
    expect(reponse(await v.action(inviterParent, { eleve: m.ana, courriel: m.courriel("parentana") })).donnees).toEqual({ etat: "soi" });
    const autre = `papa.${m.marque}@exemple.ca`;
    expect(reponse(await v.action(inviterParent, { eleve: m.ana, courriel: autre })).donnees).toEqual({ etat: "invite" });
    expect(courrielsDe(autre).at(-1)!.texte).toMatch(/\/invitation\/ouvrir#jeton=/);
  });
  it("suppriment leur compte : fermé tout de suite, effacé la nuit de l'échéance", async () => {
    const eleve = await eleveConnecte(m.ana);
    expect(reponse(await v.action(supprimerEnfant, { eleve: m.ana, mot: "supprimer" })).etat).toBe("invalide");
    expect((await v.action(supprimerEnfant, { eleve: m.ana, mot: "SUPPRIMER" })).vers).toBe("/compte/supprimer/confirme");
    const [s] = await p.db.select().from(t.students).where(eq(t.students.id, m.ana));
    expect(Math.round((s!.eraseBy!.getTime() - Date.now()) / 86_400_000)).toBe(30);
    expect((await p.db.select().from(t.enrollments).where(and(eq(t.enrollments.studentId, m.ana), isNull(t.enrollments.leftAt)))).length).toBe(0);
    const encore = await p.db.execute<{ n: number }>(sql`select count(*)::int as n from student_sessions where student_id = ${m.ana}::uuid and ended_at is null`).catch(() => null);
    if (encore) expect(encore.rows[0]!.n).toBe(0);
    expect(eleve).toBeTruthy();
    expect((await avecAdulte(parent(m.parentAna), (tx) => mesEnfants(tx, m.parentAna))).map((e) => e.id)).not.toContain(m.ana);
    // Avant l'échéance, la nuit ne touche à rien.
    await effacerEcheances();
    expect((await p.db.select().from(t.students).where(eq(t.students.id, m.ana))).length).toBe(1);
    await p.db.execute(sql`update students set erase_by = now() - interval '1 minute' where id = ${m.ana}::uuid`);
    expect((await effacerEcheances()).eleves).toBeGreaterThan(0);
    expect((await p.db.select().from(t.attempts).where(eq(t.attempts.studentId, m.ana))).length).toBe(0);
    expect((await p.db.select().from(t.students).where(and(eq(t.students.id, m.ana), eq(t.students.firstName, "Anna")))).length).toBe(0);
  });
});

it("les avis se changent un par un", async () => {
  await v.action(modifierAvis, { avis: "message", actif: false });
  await v.action(modifierAvis, { avis: "nouvelles", actif: true });
  const [s] = await p.db.select().from(t.userSettings).where(eq(t.userSettings.userId, m.parentAna));
  expect(s!.emailPreferences).toEqual({ message: false, nouvelles: true });
});
