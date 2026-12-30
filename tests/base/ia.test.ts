// Le moteur IA sur la vraie base : quota, budget, reprise, relecture, équipe. Le modèle est le faux modèle local, jamais un service.
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import PageCours from "@/app/enseignant/cours/page";
import PageStudio from "@/app/enseignant/cours/nouveau/page";
import { POST as lireFichier } from "@/app/enseignant/cours/fichier/route";
import type { CoursVue, LigneVue, TypeJeu } from "@/ecrans/ia/contrats";
import { corrigerLignes, deposerCours, devaliderJeu, effacerCours, garderNotions, offrirTypeJeu, preparerJeu, reglerMoteur, suivreCours, validerJeu, validerJeuEquipe, envoyerCoursEquipe } from "@/server/actions/ia";
import { relireContenu } from "@/server/actions/administration-b";
import { avecAdulte, avecSysteme, t, uuidV7 } from "@/server/db";
import { depense, reserver } from "@/server/ia/budget";
import { lireCoursVue } from "@/server/ia/cours";
import { ErreurIA, modeleCourant, type Modele } from "@/server/ia/modele";
import { executer, mener, reprendre } from "@/server/ia/taches";
import { coursDe, EAU, tacheDe, validee } from "./ia-aide";
import { creerMonde, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte, equipeConnectee } from "./sessions";
import type { Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let anne: Visiteur;
let bruno: Visiteur;
const ecrit: string[] = [];
beforeAll(async () => {
  // Tout ce qui part dans les journaux techniques pendant ce fichier.
  for (const n of ["log", "info", "warn", "error"] as const) vi.spyOn(console, n).mockImplementation((...a) => void ecrit.push(a.map(String).join(" ")));
  p = await proprietaire();
  m = await creerMonde(p);
  await p.db.update(t.users).set({ spaces: ["enseignant"] }).where(eq(t.users.id, m.bruno));
  anne = await adulteConnecte(m.courriel("anne"));
  bruno = await adulteConnecte(m.courriel("bruno"));
});
afterAll(async () => {
  vi.restoreAllMocks();
  await p.fermer();
});
const oublierEssais = () => p.db.delete(t.rateLimits);
const donnees = <D>(r: { reponse: { etat: string; donnees?: D } | null }): D => {
  if (r.reponse?.etat !== "ok") throw new Error(JSON.stringify(r.reponse));
  return r.reponse.donnees as D;
};
const tache = async (id: string) => (await p.db.select().from(t.aiJobs).where(eq(t.aiJobs.id, id)))[0]!;
const utilises = async (qui: "anne" | "bruno") => (await p.db.select({ n: t.usageCounters.used }).from(t.usageCounters).where(and(eq(t.usageCounters.userId, m[qui]), eq(t.usageCounters.counter, "jeu_ia"))))[0]?.n ?? 0;
const mettreQuota = async (qui: "anne" | "bruno", used: number) => {
  const mois = `${new Intl.DateTimeFormat("fr-CA", { timeZone: "America/Toronto" }).format(new Date()).slice(0, 7)}-01`;
  await p.db.insert(t.usageCounters).values({ userId: m[qui], counter: "jeu_ia", periodStart: mois, used }).onConflictDoUpdate({ target: [t.usageCounters.userId, t.usageCounters.counter, t.usageCounters.periodStart], set: { used } });
};
const voir = (qui: "anne" | "bruno", cours: string) => avecAdulte({ userId: m[qui], espace: "enseignant" }, (tx) => lireCoursVue(tx, { userId: m[qui], equipe: false }, cours));
const type = (c: CoursVue | null, x: TypeJeu) => c!.types.find((y) => y.type === x)!;
const enEnvoi = (l: readonly LigneVue[]) => l.map(({ id, a, b, choix, explication, garde, validee }) => ({ id, a, b, choix, explication, garde, validee }));
const faux = (): Modele => modeleCourant({})!;

describe("dépôt", () => {
  it("s'arrête sur un prénom de l'école, sans rien écrire ni rien envoyer", async () => {
    const avant = await p.db.$count(t.courses);
    const r = donnees(await anne.action(deposerCours, { titre: "L'eau", texte: `${EAU}\nBen a versé de l'eau dans un verre.` }));
    expect(r).toMatchObject({ etat: "noms", noms: [{ mot: "Ben", phrase: 9 }] });
    expect(donnees(await anne.action(deposerCours, { titre: "Travail de Cléo T.", texte: EAU }))).toMatchObject({ etat: "noms", noms: [{ phrase: 0 }, { phrase: 0 }] });
    expect(donnees(await anne.action(deposerCours, { titre: "L'eau", texte: `${EAU}\nÉcrire à parent@exemple.ca.` }))).toMatchObject({ etat: "noms", noms: [{ genre: "courriel" }] });
    expect(await p.db.$count(t.courses, eq(t.courses.ownerId, m.anne))).toBe(0);
    expect(await p.db.$count(t.courses)).toBeGreaterThanOrEqual(avant);
    await oublierEssais();
  });
  it("un nom arrivé dans la classe après le dépôt arrête la tâche avant l'envoi", async () => {
    const cours = await coursDe(m.anne, `${EAU}\nMaïwenn verse de l'eau dans un verre.`);
    const [eleve] = await p.db.insert(t.students).values({ id: uuidV7(), firstName: "Maïwenn", lastInitial: "P.", grade: 4, schoolId: m.ecole, origin: "classe", createdBy: m.anne }).returning({ id: t.students.id });
    await p.db.insert(t.enrollments).values({ classId: m.classeA, studentId: eleve!.id });
    const proposer = vi.fn();
    const id = uuidV7();
    await p.db.insert(t.aiJobs).values({ id, userId: m.anne, kind: "proposition", courseId: cours, templateSlug: "mots" });
    expect(await mener(id, { ...faux(), proposer }, 0)).toBe("echec");
    expect(proposer).not.toHaveBeenCalled();
    expect((await tache(id)).errorCode).toBe("nom");
  });
  it("va du texte aux notions, et chaque notion cite une phrase du cours", async () => {
    const r = donnees(await anne.action(deposerCours, { titre: "", texte: EAU, annee: 4 }));
    if (r.etat !== "depose") throw new Error(r.etat);
    const c = (await voir("anne", r.cours))!;
    expect(c).toMatchObject({ etat: "pret", matiere: "sciences", modifiable: true });
    expect(c.notions.length).toBeGreaterThan(0);
    for (const n of c.notions) expect(c.phrases).toContain(n.source);
    expect(donnees(await anne.action(suivreCours, { cours: r.cours }))).toEqual({ enCours: false });
    expect(donnees(await anne.action(garderNotions, { cours: r.cours, notions: [] }))).toEqual({ etat: "vide" });
    donnees(await anne.action(garderNotions, { cours: r.cours, notions: [c.notions[0]!.id] }));
    expect((await voir("anne", r.cours))!.notions.filter((n) => n.garde)).toHaveLength(1);
    await oublierEssais();
  });
});

describe("quota", () => {
  it("deux demandes en même temps ne dépassent pas le quota, et le même jeu ne se paie qu'une fois", async () => {
    const cours = await coursDe(m.anne);
    await mettreQuota("anne", 4);
    const r = await Promise.all((["mots", "paires", "bingo"] as const).map(async (x) => donnees(await anne.copie().action(preparerJeu, { cours, type: x })).etat));
    expect(r.sort()).toEqual(["lance", "limite", "limite"]);
    expect(await utilises("anne")).toBe(5);
    await mettreQuota("anne", 0);
    await oublierEssais();
    const autre = await coursDe(m.anne);
    const d = await Promise.all([1, 2, 3].map(async () => donnees(await anne.copie().action(preparerJeu, { cours: autre, type: "mots" })).etat));
    expect(d.sort()).toEqual(["deja", "deja", "lance"]);
    expect(await utilises("anne")).toBe(1);
    await oublierEssais();
  });
  it("une ligne validée sans contenu ni jeu (données de démonstration) est une place libre", async () => {
    const cours = await coursDe(m.anne);
    const id = uuidV7();
    await p.db.insert(t.aiJobs).values({ id, userId: m.anne, kind: "proposition", courseId: cours, templateSlug: "quiz", status: "valide" });
    expect(type(await voir("anne", cours), "quiz").etat).toBe("a_preparer");
    expect(donnees(await anne.action(preparerJeu, { cours, type: "quiz" }))).toEqual({ etat: "lance", tache: id });
    expect(type(await voir("anne", cours), "quiz").etat).toBe("pret");
    await oublierEssais();
  });
  it("un échec rend le jeu, une seule fois, et garde le coût", async () => {
    await mettreQuota("anne", 1);
    const cours = await coursDe(m.anne);
    const id = uuidV7();
    const periode = (await p.db.select().from(t.usageCounters).where(eq(t.usageCounters.userId, m.anne)))[0]!.periodStart;
    await p.db.insert(t.aiJobs).values({ id, userId: m.anne, kind: "proposition", courseId: cours, templateSlug: "mots", options: { quota: periode } });
    const casse: Modele = { ...faux(), proposer: () => Promise.reject(new ErreurIA("reponse", { entree: 1000, sortie: 100 })) };
    expect(await mener(id, casse, 0)).toBe("echec");
    expect(await tache(id)).toMatchObject({ status: "echec", errorCode: "reponse", tries: 3 });
    expect(await utilises("anne")).toBe(0);
    expect(await p.db.$count(t.aiUsage, eq(t.aiUsage.jobId, id))).toBe(3);
    expect(await mener(id, casse, 0)).toBe("rien");
    expect(await utilises("anne")).toBe(0);
  });
  it("un cours qui ne suffit pas : rien d'inventé, rien de compté", async () => {
    await mettreQuota("anne", 0);
    const cours = await coursDe(m.anne);
    expect(donnees(await anne.action(preparerJeu, { cours, type: "frise" }))).toEqual({ etat: "manque" });
    expect(await utilises("anne")).toBe(0);
    // Un modèle qui invente ses sources : toutes ses lignes tombent, la tâche échoue, le jeu revient.
    const id = uuidV7();
    await p.db.insert(t.aiJobs).values({ id, userId: m.anne, kind: "proposition", courseId: cours, templateSlug: "paires" });
    const menteur: Modele = { ...faux(), proposer: async (d) => { const r = await faux().proposer(d); return { ...r, sortie: { ...r.sortie, lignes: r.sortie.lignes.map((l) => ({ ...l, citation: "Une phrase que le cours ne dit pas." })) } }; } };
    expect(await mener(id, menteur, 0)).toBe("echec");
    expect((await tache(id)).errorCode).toBe("manque");
    expect(type(await voir("anne", cours), "paires")).toMatchObject({ fit: 0, lignes: [] });
    await oublierEssais();
  });
});

describe("budget et reprise", () => {
  /** Un modèle si cher que sa réservation prend plus de la moitié du budget. */
  const cher = async (): Promise<Modele> => {
    const f = faux();
    const reste = 5_000_000 - (await avecSysteme("essai", (tx) => depense(tx)));
    const prix = Math.floor((reste * 0.6 * 1000) / 12_000);
    return { ...f, reglages: { ...f.reglages, prixEntree: 0, prixSortie: prix }, proposer: async (d) => { await new Promise((r) => setTimeout(r, 400)); return { ...(await f.proposer(d)), jetons: { entree: 0, sortie: 0 } }; } };
  };
  it("deux tâches en même temps ne dépassent pas le budget", async () => {
    const cours = await coursDe(m.anne);
    const ids = [uuidV7(), uuidV7()];
    await p.db.insert(t.aiJobs).values(ids.map((id, i) => ({ id, userId: m.anne, kind: "proposition" as const, courseId: cours, templateSlug: ["mots", "paires"][i]! })));
    const modele = await cher();
    expect((await Promise.all(ids.map((id) => executer(id, modele)))).sort()).toEqual(["echec", "fait"]);
    expect((await Promise.all(ids.map(tache))).map((x) => x.errorCode).sort()).toEqual(["budget", null].sort());
  });
  it("prévient au seuil et refuse au plafond", async () => {
    await avecSysteme("essai", async (tx) => {
      const deja = await depense(tx);
      const budgetCents = Math.ceil(deja / 1000) + 1000;
      const reste = budgetCents * 1000 - deja;
      const r = { budgetCents, alerte: 99 };
      expect(await reserver(tx, uuidV7(), reste, r)).toMatchObject({ ok: true, alerte: 100 });
      expect(await reserver(tx, uuidV7(), reste + 1, r)).toEqual({ ok: false });
      expect(await reserver(tx, uuidV7(), 1, { budgetCents: budgetCents * 100, alerte: 80 })).toEqual({ ok: true, alerte: null });
    });
  });
  it("une tâche coupée se reprend, et ce qu'elle avait réservé est compté", async () => {
    const cours = await coursDe(m.anne);
    const id = uuidV7();
    await p.db.insert(t.aiJobs).values({ id, userId: m.anne, kind: "proposition", courseId: cours, templateSlug: "mots", status: "en_cours", tries: 1, startedAt: new Date(), options: { reserve: 777 } });
    expect(await executer(id)).toBe("rien"); // encore tenue
    await p.db.update(t.aiJobs).set({ startedAt: sql`now() - interval '5 minutes'` }).where(eq(t.aiJobs.id, id));
    const deux = await Promise.all([executer(id), executer(id)]);
    expect(deux.sort()).toEqual(["fait", "rien"]);
    expect((await p.db.select({ c: t.aiUsage.costMillicents }).from(t.aiUsage).where(eq(t.aiUsage.jobId, id))).map((x) => x.c)).toContain(777);
    expect((await tache(id)).options).not.toHaveProperty("reserve");
  });
  it("la tâche planifiée ramasse une demande oubliée", async () => {
    const cours = await coursDe(m.anne);
    const id = uuidV7();
    await p.db.insert(t.aiJobs).values({ id, userId: m.anne, kind: "proposition", courseId: cours, templateSlug: "mots", createdAt: sql`now() - interval '30 days'` });
    await reprendre(5);
    expect((await tache(id)).status).toBe("pret");
  });
  it("sans clé hors d'un ordinateur local, une tâche échoue proprement : jamais de faux modèle", async () => {
    const cours = await coursDe(m.anne);
    const id = uuidV7();
    await p.db.insert(t.aiJobs).values({ id, userId: m.anne, kind: "proposition", courseId: cours, templateSlug: "mots" });
    expect(modeleCourant({ VERCEL: "1", VERCEL_ENV: "production", NODE_ENV: "production" })).toBeNull();
    expect(await executer(id, null)).toBe("echec");
    expect((await tache(id)).errorCode).toBe("ferme");
  });
});

describe("relecture", () => {
  it("aucun jeu n'existe avant la validation d'une personne ; chaque ligne garde sa source", async () => {
    const { cours, tache: id } = await tacheDe(m.anne, "quiz");
    expect(await p.db.$count(t.games, eq(t.games.courseId, cours))).toBe(0);
    const { jeu } = donnees(await anne.action(validerJeu, { tache: id })) as { jeu: string };
    expect((await p.db.select().from(t.games).where(eq(t.games.id, jeu)))[0]).toMatchObject({ ownerId: m.anne, origin: "ia", status: "pret", templateSlug: "quiz" });
    const [v] = await p.db.select().from(t.gameVersions).where(eq(t.gameVersions.gameId, jeu));
    expect(v).toMatchObject({ validatedBy: m.anne });
    const c = (await voir("anne", cours))!;
    const items = await p.db.select().from(t.gameItems).where(eq(t.gameItems.gameVersionId, v!.id));
    expect(items.length).toBeGreaterThanOrEqual(3);
    for (const i of items) expect(c.phrases).toContain(i.sourceText);
    // Deux clics : un seul jeu.
    expect(donnees(await anne.action(validerJeu, { tache: id }))).toEqual({ etat: "valide", jeu });
    // Corriger remet le jeu à relire, et valider de nouveau fait une version de plus.
    const l = enEnvoi(type(c, "quiz").lignes);
    donnees(await anne.action(corrigerLignes, { tache: id, lignes: [{ ...l[0]!, explication: "La glace est de l'eau solide." }, ...l.slice(1)] }));
    expect((await p.db.select({ s: t.games.status }).from(t.games).where(eq(t.games.id, jeu)))[0]!.s).toBe("a_relire");
    expect(type(await voir("anne", cours), "quiz").lignes[0]!.doute).toBe("corrigee");
    expect(donnees(await anne.action(validerJeu, { tache: id }))).toEqual({ etat: "valide", jeu });
    expect(await p.db.$count(t.gameVersions, eq(t.gameVersions.gameId, jeu))).toBe(2);
    donnees(await anne.action(devaliderJeu, { tache: id }));
    expect((await p.db.select({ s: t.games.status }).from(t.games).where(eq(t.games.id, jeu)))[0]!.s).toBe("a_relire");
  });
  it("une ligne vide, un nom d'élève ou trop peu de lignes empêchent de valider ; le travail reste", async () => {
    const { cours, tache: id } = await tacheDe(m.anne, "paires");
    const l = enEnvoi(type(await voir("anne", cours), "paires").lignes);
    const envoyer = async (x: typeof l) => donnees(await anne.action(corrigerLignes, { tache: id, lignes: x })) as { fautes: { code: string; ligne?: string }[] };
    expect((await envoyer([{ ...l[0]!, b: "" }, ...l.slice(1)])).fautes).toEqual([{ code: "vide", ligne: l[0]!.id }]);
    expect((await envoyer([{ ...l[0]!, b: "Ce que Ben a dit" }, ...l.slice(1)])).fautes).toEqual([{ code: "nom", ligne: l[0]!.id }]);
    expect(donnees(await anne.action(validerJeu, { tache: id }))).toMatchObject({ etat: "fautes" });
    expect(type(await voir("anne", cours), "paires").lignes[0]!.b).toBe("Ce que Ben a dit");
    await envoyer(l.map((x) => ({ ...x, garde: false })));
    expect(donnees(await anne.action(validerJeu, { tache: id }))).toMatchObject({ etat: "fautes", fautes: [{ code: "peu" }] });
    expect(await p.db.$count(t.games, eq(t.games.courseId, cours))).toBe(0);
  });
  it("les lignes d'une autre proposition ne passent pas ; un cours supprimé emporte ses propositions, pas ses jeux", async () => {
    const x = await validee(m.anne);
    const autre = await tacheDe(m.anne, "mots");
    donnees(await anne.action(corrigerLignes, { tache: autre.tache, lignes: [{ id: "inventee", a: "zzfaux", b: "", garde: true, validee: true }] }));
    expect(JSON.stringify((await tache(autre.tache)).result)).not.toContain("zzfaux");
    donnees(await anne.action(effacerCours, { cours: x.cours }));
    expect(await voir("anne", x.cours)).toBeNull();
    expect((await p.db.select({ s: t.games.status }).from(t.games).where(eq(t.games.id, x.jeu)))[0]!.s).toBe("pret");
  });
  it("le cours d'un collègue reste introuvable, par l'adresse aussi", async () => {
    const cours = await coursDe(m.anne);
    expect(await voir("bruno", cours)).toBeNull();
    for (const page of [PageCours, PageStudio]) {
      const { rendu } = await bruno.page(page as never, {}, { cours });
      expect(JSON.stringify(rendu ?? "")).not.toContain("états");
    }
  });
});

describe("équipe", () => {
  let camille: Visiteur;
  beforeAll(async () => void (camille = (await equipeConnectee(m.courriel("admin"))).v));
  it("valide, envoie en relecture, et quelqu'un d'autre publie", async () => {
    const { v: relecteur } = await equipeConnectee(m.courriel("relecture"));
    const x = await tacheDe(m.admin, "mots");
    const { jeu } = donnees(await camille.action(validerJeuEquipe, { tache: x.tache })) as { jeu: string };
    expect(donnees(await camille.action(envoyerCoursEquipe, { cours: x.cours }))).toEqual({ etat: "envoye", nombre: 1 });
    const [i] = await p.db.select().from(t.libraryItems).where(eq(t.libraryItems.gameId, jeu));
    expect(i).toMatchObject({ status: "en_attente", sharedBy: m.admin });
    const demande = { contenu: i!.id, decision: "publie", controles: { faits: true, niveau: true, droits: true, eleves: true }, avis: {}, commentaire: "", vu: i!.submittedAt.toISOString() };
    expect(donnees(await camille.action(relireContenu, demande))).toEqual({ etat: "sienne" });
    expect((await p.db.select().from(t.libraryItems).where(eq(t.libraryItems.gameId, jeu)))[0]!.status).toBe("en_attente");
    expect(donnees(await relecteur.action(relireContenu, demande))).toMatchObject({ etat: "fait", decision: "publie" });
  });
  it("un type en pause n'est plus proposé ; la relecture obligatoire ne s'éteint pas", async () => {
    const cours = await coursDe(m.anne);
    donnees(await camille.action(offrirTypeJeu, { type: "lettres", offert: false }));
    expect((await voir("anne", cours))!.types.some((x) => x.type === "lettres")).toBe(false);
    expect(donnees(await anne.action(preparerJeu, { cours, type: "lettres" }))).toEqual({ etat: "retire" });
    donnees(await camille.action(offrirTypeJeu, { type: "lettres", offert: true }));
    const regles = { liberte: "fidele", programme: "QC", quotaGratuit: 5, quotaPro: 60, alerte: 80, budgetCents: 5000, photos: true };
    donnees(await camille.action(reglerMoteur, { ...regles, relecture: false, source: false, noms: false }));
    const fixes = (await p.db.select().from(t.platformSettings)).filter((x) => /^ia\.(relecture|source|noms)/.test(x.key));
    expect(fixes.map((x) => x.value)).toEqual([true, true, true]);
    expect((await camille.action(reglerMoteur, { ...regles, quotaGratuit: -1 })).reponse).toMatchObject({ etat: "invalide" });
  });
});

describe("fichiers et journaux", () => {
  it("lit le type sur le contenu, et ne garde rien", async () => {
    const envoyer = async (contenu: Buffer | string) => (await anne.route(lireFichier, { methode: "POST", corps: { contenu: Buffer.from(contenu).toString("base64") }, entetes: { "content-type": "application/json" } })).json() as Promise<{ etat: string; raison?: string }>;
    expect(await envoyer("%PDF-1.7 pas un vrai")).toMatchObject({ etat: "refus" });
    expect(await envoyer(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]))).toEqual({ etat: "refus", raison: "photo" });
    expect(await envoyer("un simple texte")).toEqual({ etat: "refus", raison: "format" });
    expect(await p.db.$count(t.courseFiles, eq(t.courseFiles.courseId, m.jeu))).toBe(0);
  });
  it("aucun journal ne contient un morceau de cours, un prénom ou un courriel", async () => {
    const tout = ecrit.join("\n");
    expect(tout).toContain("IA : tâche en échec");
    for (const x of ["glace", "vapeur", "Maïwenn", "Cléo", "exemple.ca", "inventé"]) expect(tout).not.toContain(x);
    const journal = JSON.stringify(await p.db.select().from(t.auditLog).where(eq(t.auditLog.actorId, m.anne)));
    expect(journal).toContain("ia_jeu_valide");
    expect(journal).not.toMatch(/glace|vapeur|états/);
  });
});
