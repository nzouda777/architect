// Chaque tâche planifiée, jouée deux fois : la deuxième ne change rien.
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as routeAccords } from "@/app/api/taches/accords/route";
import { GET as routeAnalyses } from "@/app/api/taches/analyses/route";
import { GET as routeBilans } from "@/app/api/taches/bilans/route";
import { GET as routeEcarts } from "@/app/api/taches/ecarts/route";
import { GET as routeEffacement } from "@/app/api/taches/effacement/route";
import { GET as routeIA } from "@/app/api/taches/ia/route";
import { GET as routeLigues } from "@/app/api/taches/ligues/route";
import { GET as routeMesures } from "@/app/api/taches/mesures/route";
import { GET as routeNuit } from "@/app/api/taches/nuit/route";
import { GET as routePaiements } from "@/app/api/taches/paiements/route";
import { GET as routeService } from "@/app/api/taches/service/route";
import crons from "../../vercel.json";
import { mettreEnFile, viderFile } from "@/server/courrier/file";
import { avecSysteme, t, uuidV7 } from "@/server/db";
import { relancerAccords } from "@/server/ecole/accords";
import { stockage } from "@/server/fichiers/stockage";
import { analyser } from "@/server/taches/analyses";
import { faireBilans, semaineDuBilan } from "@/server/taches/bilans";
import { jouer } from "@/server/taches/cadre";
import { effacer } from "@/server/taches/effacement";
import { suivreLigues } from "@/server/taches/ligues";
import { mesurerJour } from "@/server/taches/mesures";
import { essayerExports, FABRIQUES } from "@/server/exports/fabrique";
import { mesurerServices } from "@/server/taches/service";
import { decalerJour, instantLocal, momentLocal } from "@/server/temps-de-jeu";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { courrielsDe, Visiteur } from "./visiteur";

const CLE = vi.hoisted(() => (process.env.CRON_SECRET = "cle-inventee-pour-les-essais-0123456789abcdef"));
const ROUTES = { accords: routeAccords, analyses: routeAnalyses, bilans: routeBilans, ecarts: routeEcarts, effacement: routeEffacement, ia: routeIA, ligues: routeLigues, mesures: routeMesures, nuit: routeNuit, paiements: routePaiements, service: routeService };

let p: Proprietaire;
let m: Monde;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
});
afterAll(() => p.fermer());
const compter = async (table: string, condition: string, valeurs: unknown[]) => (await p.client.query<{ n: number }>(`select count(*)::int as n from ${table} where ${condition}`, valeurs)).rows[0]!.n;

describe("le cadre", () => {
  it("joue une fois par période, même à deux en même temps, et reprend après un échec", async () => {
    const nom = `essai-${m.marque}`;
    let fois = 0;
    const faire = async () => ({ fois: ++fois });
    const deux = await Promise.all([jouer(nom, "a", faire), jouer(nom, "a", faire)]);
    expect(deux.map((x) => x.etat).sort()).toEqual(["deja", "fait"]);
    expect(await jouer(nom, "a", faire)).toEqual({ etat: "deja" });
    expect(await jouer(nom, "a", faire, { rejouable: true })).toEqual({ etat: "fait", fois: 2 });
    await expect(jouer(nom, "b", () => Promise.reject(new Error("panne")))).rejects.toThrow("panne");
    expect(await jouer(nom, "b", faire)).toEqual({ etat: "fait", fois: 3 });
    // Un passage coupé net se reprend, mais pas tout de suite.
    await p.client.query("update job_runs set status = 'en_cours', started_at = now() where job = $1", [nom]);
    expect((await jouer(nom, "a", faire, { rejouable: true })).etat).toBe("deja");
    await p.client.query("update job_runs set started_at = now() - interval '11 minutes' where job = $1", [nom]);
    expect((await jouer(nom, "a", faire)).etat).toBe("fait");
  });
  it.each(Object.entries(ROUTES))("%s : refuse un appel sans la bonne clé, et figure dans vercel.json", async (nom, route) => {
    expect((await new Visiteur().route(route)).status).toBe(401);
    expect((await new Visiteur().route(route, { entetes: { authorization: "Bearer faux" } })).status).toBe(401);
    expect(crons.crons.some((c) => c.path === `/api/taches/${nom}`)).toBe(true);
  });
  it("aucune tâche ne passe plus d'une fois par jour : l'offre gratuite de Vercel refuserait le déploiement", () => {
    for (const c of crons.crons) expect(c.schedule, c.path).toMatch(/^\d{1,2} \d{1,2} /);
  });
  it.each(Object.entries(ROUTES).filter(([nom]) => nom !== "nuit"))("%s : répond deux fois à Vercel, sans donner autre chose que des nombres", async (_, route) => {
    for (let i = 0; i < 2; i++) {
      const r = await new Visiteur().route(route, { entetes: { authorization: `Bearer ${CLE}` } });
      expect(r.status).toBe(200);
      const corps = (await r.json()) as Record<string, unknown>;
      for (const [k, v] of Object.entries(corps)) expect(typeof v === "number" || k === "etat" || k === "jour").toBe(true);
    }
  });
});

describe("effacement", () => {
  it("un élève sans activité depuis douze mois part ; une leçon ou une entrée récente le garde", async () => {
    const eleve = async (cree: Date, active: Date | null) => {
      const id = uuidV7();
      await p.db.insert(t.students).values({ id, firstName: "Lou", grade: 2, origin: "famille", createdAt: cree, lastActiveAt: active });
      return id;
    };
    const [vieux, jamais, lecteur, entre, recent] = [await eleve(dans(-900), dans(-380)), await eleve(dans(-380), null), await eleve(dans(-900), dans(-380)), await eleve(dans(-900), dans(-380)), await eleve(dans(-900), dans(-300))];
    await p.db.insert(t.playTime).values({ studentId: lecteur, day: dans(-20).toISOString().slice(0, 10), activity: "lecon", minutes: 5 });
    await p.db.insert(t.studentSessions).values({ studentId: entre, tokenHash: `h-${entre}`, method: "carte", expiresAt: dans(-9.8), createdAt: dans(-10) });
    expect((await effacer()).eleves).toBe(2);
    expect((await p.db.select({ id: t.students.id }).from(t.students).where(inArray(t.students.id, [vieux, jamais, lecteur, entre, recent]))).map((x) => x.id).sort()).toEqual([lecteur, entre, recent].sort());
    expect((await effacer()).eleves).toBe(0);
    expect(await compter("audit_log", "action = 'eleve_efface' and target_id = any($1)", [[vieux, jamais]])).toBe(2);
  });

  it("un compte dû part avec ses fichiers ; ce qui sert aux élèves et à la loi reste, sans son nom", async () => {
    const s = stockage();
    const [fichier, sortie] = [`cours/${uuidV7()}.pdf`, `exports/${uuidV7()}.docx`];
    await s.deposer(fichier, Buffer.from("cours"));
    await s.deposer(sortie, Buffer.from("fiche"));
    const cours = uuidV7();
    await p.db.insert(t.courses).values({ id: cours, ownerId: m.anne, title: "Mon cours", subject: "sciences" });
    const [phrase] = await p.db.insert(t.courseSentences).values({ courseId: cours, position: 1, body: "La glace est solide." }).returning();
    await p.db.insert(t.courseFiles).values({ courseId: cours, storageKey: fichier, kind: t.courseFiles.kind.enumValues[0], sizeBytes: 5 });
    await p.db.insert(t.exports_).values({ userId: m.anne, kind: "fiche", format: "docx", fileName: "fiche.docx", storageKey: sortie });
    // Un jeu joué par Ana, un autre jamais ouvert.
    await p.db.update(t.games).set({ courseId: cours }).where(eq(t.games.id, m.jeu));
    await p.db.insert(t.gameItems).values({ gameVersionId: m.version, position: 1, prompt: "Glace", answer: "Solide", byAi: true, sentenceId: phrase!.id, sourceText: "La glace est solide." });
    await p.db.insert(t.libraryItems).values({ gameId: m.jeu, sharedBy: m.anne, authorLabel: "Anne", subjectLabel: "Sciences", status: "publie" });
    const neuf = uuidV7();
    await p.db.insert(t.games).values({ id: neuf, ownerId: m.anne, templateSlug: m.modele, title: "Jamais joué", subject: "sciences" });
    // Une classe à elle seule, hors école.
    const seule = uuidV7();
    await p.db.insert(t.classes).values({ id: seule, name: "4e S", grade: 4, schoolYear: "2026-2027", createdBy: m.anne });
    await p.db.insert(t.classTeachers).values({ classId: seule, userId: m.anne });
    await p.db.insert(t.classCodes).values({ classId: seule, code: `SEULE-${m.marque.replace(/\D/g, "").padEnd(4, "7").slice(0, 4)}`, expiresAt: dans(30) });
    // Une facture payée.
    const client = uuidV7();
    await p.db.insert(t.billingCustomers).values({ id: client, userId: m.anne, billingEmail: m.courriel("anne"), province: "QC", postalCode: "H2X 1Y4", cardLast4: "4242" });
    const [abo] = await p.db.insert(t.subscriptions).values({ customerId: client, plan: "pro", interval: "mois", priceCents: 899, status: "actif", stripeSubscriptionId: `sub_${m.marque}` }).returning();
    await p.db.insert(t.invoices).values({ number: `ARC-${m.marque}`, customerId: client, subscriptionId: abo!.id, description: "Pro", subtotalCents: 899, totalCents: 899, province: "QC", status: "payee", paidAt: new Date() });
    await p.db.insert(t.supportTickets).values({ userId: null, contactName: "Anne", contactEmail: m.courriel("anne"), subject: "Aide" });
    await p.db.insert(t.dataRequests).values({ kind: "suppression", requestedBy: m.anne, dueAt: dans(20) });
    const la = () => compter("users", "id = $1", [m.anne]);

    // Pas encore l'heure.
    await p.db.update(t.users).set({ status: "ferme", eraseBy: dans(5) }).where(eq(t.users.id, m.anne));
    expect((await effacer()).comptes).toBe(0);
    expect(await avecSysteme("essai", async (tx) => (await tx.execute<{ ok: boolean }>(sql`select app.effacer_compte(${m.anne}::uuid) as ok`)).rows[0]!.ok)).toBe(false);

    // L'heure est passée, mais un abonnement court encore : on n'efface pas une personne qui paie.
    await p.db.update(t.users).set({ eraseBy: dans(-0.01) }).where(eq(t.users.id, m.anne));
    expect(await effacer()).toMatchObject({ comptes: 0, abonnes: 1, echecs: 0 });
    expect([await la(), (await s.lire(fichier))?.toString()]).toEqual([1, "cours"]);

    await p.db.update(t.subscriptions).set({ status: "arrete", endedAt: new Date() }).where(eq(t.subscriptions.id, abo!.id));
    expect(await effacer()).toMatchObject({ comptes: 1, abonnes: 0, echecs: 0, fichiers: 2 });
    expect(await la()).toBe(0);
    expect([await s.lire(fichier), await s.lire(sortie)]).toEqual([null, null]);
    expect(await compter("courses", "id = $1", [cours])).toBe(0);
    expect(await compter("games", "id = $1", [neuf])).toBe(0);
    // La partie d'Ana et le titre du jeu restent.
    expect(await compter("attempts", "game_id = $1", [m.jeu])).toBe(3);
    const [jeu] = await p.db.select().from(t.games).where(eq(t.games.id, m.jeu));
    expect(jeu).toMatchObject({ ownerId: null, courseId: null, status: "retire", title: "Les états de l'eau" });
    expect((await p.db.select().from(t.gameItems).where(eq(t.gameItems.gameVersionId, m.version)))[0]).toMatchObject({ sourceText: "", sentenceId: null });
    expect(await compter("library_items", "game_id = $1", [m.jeu])).toBe(0);
    // Classe de l'école gardée, classe seule fermée avec son code.
    expect(await compter("classes", "id = $1 and archived_at is null", [m.classeA])).toBe(1);
    expect(await compter("classes", "id = $1 and archived_at is not null", [seule])).toBe(1);
    expect(await compter("class_codes", "class_id = $1 and revoked_at is null", [seule])).toBe(0);
    // Factures gardées, client sans nom.
    expect(await compter("invoices", "customer_id = $1", [client])).toBe(1);
    expect((await p.db.select().from(t.billingCustomers).where(eq(t.billingCustomers.id, client)))[0]).toMatchObject({ userId: null, billingEmail: "", postalCode: null, cardLast4: null });
    expect(await compter("data_requests", "kind = 'suppression' and status = 'faite' and requested_by is null and created_at > now() - interval '1 hour'", [])).toBeGreaterThan(0);

    // Son courriel ne se trouve plus nulle part.
    const colonnes = await p.client.query<{ tab: string; col: string }>("select table_name as tab, column_name as col from information_schema.columns where table_schema = 'public' and data_type in ('text', 'jsonb')");
    const restes: string[] = [];
    for (const { tab, col } of colonnes.rows) if (await compter(`"${tab}"`, `"${col}"::text ilike $1`, [`%${m.courriel("anne")}%`])) restes.push(`${tab}.${col}`);
    expect(restes).toEqual([]);
    expect(await effacer()).toMatchObject({ comptes: 0, abonnes: 0, echecs: 0, fichiers: 0 });
  });

  it("un élève part avec les fichiers où il figure, et reste si l'un d'eux résiste", async () => {
    const n = await creerMonde(p);
    const cle = () => `exports/${uuidV7()}.pdf`;
    const [bilan, resultats, autre] = [cle(), cle(), cle()];
    for (const c of [bilan, resultats, autre]) await stockage().deposer(c, Buffer.from("x"));
    const base = { userId: n.anne, format: "pdf" as const, fileName: "f.pdf" };
    await p.db.insert(t.exports_).values([
      { ...base, kind: "bilan", studentId: n.ana, storageKey: bilan },
      { ...base, kind: "resultats", assignmentId: n.defi, storageKey: resultats },
      { ...base, kind: "fiche", gameId: n.jeu, storageKey: autre },
    ]);
    const [mauvais] = await p.db.insert(t.exports_).values({ ...base, kind: "diplomes", studentId: n.ana, storageKey: "../interdit" }).returning();
    await p.db.update(t.students).set({ eraseBy: dans(-1) }).where(eq(t.students.id, n.ana));
    expect(await effacer()).toMatchObject({ eleves: 0, retards: 1 });
    expect(await compter("students", "id = $1", [n.ana])).toBe(1);
    await p.db.update(t.exports_).set({ storageKey: null }).where(eq(t.exports_.id, mauvais!.id));
    expect(await effacer()).toMatchObject({ eleves: 1, retards: 0 });
    expect(await Promise.all([bilan, resultats, autre].map(async (c) => (await stockage().lire(c)) !== null))).toEqual([false, false, true]);
    expect(await effacer()).toMatchObject({ eleves: 0, retards: 0 });
    await stockage().effacer(autre);
  });

  it("un stockage en panne garde le compte pour la nuit suivante", async () => {
    await p.db.insert(t.exports_).values({ userId: m.bruno, kind: "fiche", format: "docx", fileName: "f.docx", storageKey: "../interdit" });
    await p.db.update(t.users).set({ eraseBy: dans(-1) }).where(eq(t.users.id, m.bruno));
    expect(await effacer()).toMatchObject({ comptes: 0, echecs: 1 });
    expect(await compter("users", "id = $1", [m.bruno])).toBe(1);
    await p.db.update(t.exports_).set({ storageKey: null }).where(and(eq(t.exports_.userId, m.bruno)));
    expect(await effacer()).toMatchObject({ comptes: 1, echecs: 0 });
  });

  it("n'est ouvert à personne d'autre qu'une tâche", async () => {
    const { avecAdulte } = await import("@/server/db");
    await expect(avecAdulte({ userId: m.direction, espace: "ecole" }, (tx) => tx.execute(sql`select app.effacer_compte(${m.parentBen}::uuid)`))).rejects.toThrow();
    expect((await avecAdulte({ userId: m.direction, espace: "ecole" }, (tx) => tx.execute(sql`select app.eleves_a_effacer(10)`))).rows).toEqual([]);
  });
});

/** Un jeu sur une notion, avec ses questions, et des parties jouées : `justes` réponses sur `total`, une par question. */
async function jeuDe(m: Monde, notion: string, questions: string[]) {
  const [jeu, version] = [uuidV7(), uuidV7()];
  await p.db.insert(t.games).values({ id: jeu, ownerId: m.bruno, templateSlug: m.modele, title: "Jeu", subject: "mathematique", status: "pret", skillSlug: notion });
  await p.db.insert(t.gameVersions).values({ id: version, gameId: jeu, version: 1, validatedBy: m.bruno, validatedAt: new Date() });
  const items = await p.db.insert(t.gameItems).values(questions.map((prompt, i) => ({ gameVersionId: version, position: i + 1, prompt, answer: "x" }))).returning({ id: t.gameItems.id });
  return async (eleve: string, le: Date, reponses: boolean[], classe: string | null = null) => {
    const id = uuidV7();
    await p.db.insert(t.attempts).values({ id, studentId: eleve, gameId: jeu, gameVersionId: version, context: classe ? "classe" : "maison", classId: classe, maxPoints: 100, itemCount: reponses.length, status: "terminee", startedAt: new Date(le.getTime() - 60_000), finishedAt: le, points: 50 });
    await p.db.insert(t.attemptEvents).values(reponses.map((correct, i) => ({ attemptId: id, seq: i + 1, kind: "reponse" as const, correct, gameItemId: items[i % items.length]!.id, createdAt: le })));
  };
}
const oui = (n: number) => Array<boolean>(n).fill(true);
const non = (n: number) => Array<boolean>(n).fill(false);

describe("bilans du dimanche", () => {
  it("connaît l'heure de Toronto, été comme hiver", () => {
    expect(semaineDuBilan(new Date("2026-12-20T22:59:00Z"))).toBeNull();
    expect(semaineDuBilan(new Date("2026-12-20T23:00:00Z"))).toBe("2026-12-14");
    expect(semaineDuBilan(new Date("2026-07-19T22:00:00Z"))).toBe("2026-07-13");
    expect(semaineDuBilan(new Date("2026-12-21T03:30:00Z"))).toBe("2026-12-14");
    expect(semaineDuBilan(new Date("2026-12-21T06:00:00Z"))).toBe("2026-12-14");
    expect(semaineDuBilan(new Date("2026-12-22T06:00:00Z"))).toBeNull();
  });

  it("écrit un bilan par enfant qui a joué, un courriel par parent qui le veut, et rien la deuxième fois", async () => {
    const n = await creerMonde(p);
    const [forte, faible] = ["calcul", "lecture"];
    const soir = new Date("2026-12-20T23:30:00Z");
    const jeudi = new Date("2026-12-17T21:00:00Z");
    const [a, b] = [await jeuDe(n, forte, ["1", "2"]), await jeuDe(n, faible, ["3", "4"])];
    await a(n.ana, jeudi, [...oui(8), ...non(2)]);
    await b(n.ana, jeudi, [...oui(3), ...non(7)]);
    await a(n.ben, jeudi, oui(3)); // trop peu pour conclure
    await b(n.cleo, jeudi, oui(10)); // aucun parent
    await a(n.zoe, new Date("2026-12-10T21:00:00Z"), oui(10)); // la semaine d'avant
    await p.db.insert(t.userSettings).values({ userId: n.parentBen, emailPreferences: { bilan: false } });

    expect(await faireBilans(new Date("2026-12-20T20:00:00Z"))).toEqual({ etat: "trop_tot" });
    expect(await faireBilans(soir)).toMatchObject({ etat: "fait", bilans: 2, courriels: 1, envoyes: 1, echecs: 0 });
    const lus = () => p.db.select().from(t.weeklyReports).where(and(inArray(t.weeklyReports.studentId, [n.ana, n.ben, n.cleo, n.zoe]), eq(t.weeklyReports.weekStart, "2026-12-14")));
    const avant = await lus();
    expect(avant.map((x) => x.studentId).sort()).toEqual([n.ana, n.ben].sort());
    expect(avant.find((x) => x.studentId === n.ana)).toMatchObject({ goodSkill: forte, goodDetail: "10 questions, 8 réussies du premier coup.", hardSkill: faible, hardDetail: "10 questions, 3 réussies du premier coup." });
    expect(avant.find((x) => x.studentId === n.ben)).toMatchObject({ goodSkill: null, hardSkill: null, goodDetail: "Pas assez de réponses cette semaine pour le dire." });
    const recus = courrielsDe(n.courriel("parentana"));
    expect(recus).toHaveLength(1);
    expect(`${recus[0]!.sujet} ${recus[0]!.texte}`).not.toMatch(/Ana|Calcul|Lecture/);
    expect(recus[0]!.texte).toContain(`/famille/enfants/${n.ana}/bilan`);
    expect(courrielsDe(n.courriel("parentben"))).toHaveLength(0);

    // Deuxième passage, puis un passage repris après une coupure, avec une partie arrivée entre-temps.
    expect(await faireBilans(soir)).toMatchObject({ etat: "deja", envoyes: 0 });
    await b(n.ana, jeudi, non(10));
    await p.client.query("update job_runs set status = 'echec' where job = 'bilans'");
    expect(await faireBilans(soir)).toMatchObject({ etat: "fait", bilans: 0, courriels: 0, envoyes: 0 });
    expect(await lus()).toEqual(avant);
    expect(courrielsDe(n.courriel("parentana"))).toHaveLength(1);
  });

  it("la file réessaie un envoi raté, s'arrête après cinq, et n'écrit pas à un compte fermé", async () => {
    const n = await creerMonde(p);
    const gabarit = `essai-${n.marque}`;
    await avecSysteme("essai", (tx) => mettreEnFile(tx, [{ gabarit, personne: n.bruno, cle: `${gabarit}:1` }, { gabarit, personne: n.anne, cle: `${gabarit}:2` }]));
    expect(await avecSysteme("essai", (tx) => mettreEnFile(tx, [{ gabarit, personne: n.bruno, cle: `${gabarit}:1` }]))).toBe(0);
    await p.db.update(t.users).set({ status: "ferme" }).where(eq(t.users.id, n.anne));
    let fois = 0;
    const rate = async () => (fois++, false);
    const plusTard = () => p.client.query("update email_log set sent_at = sent_at - interval '11 minutes' where template = $1", [gabarit]);
    expect(await viderFile(gabarit, rate)).toEqual({ envoyes: 0, echecs: 1 });
    expect(await viderFile(gabarit, rate)).toEqual({ envoyes: 0, echecs: 0 }); // pas tout de suite
    for (let i = 0; i < 6; i++) {
      await plusTard();
      await viderFile(gabarit, rate);
    }
    expect(fois).toBe(5);
    expect(await compter("email_log", "template = $1 and status = 'echec'", [gabarit])).toBe(1);
    expect(await compter("email_log", "template = $1", [gabarit])).toBe(1);
  });
});

describe("analyses de classe", () => {
  it("dit ce qui bloque avec ses chiffres, jamais pour un partage refusé, et ne change rien la deuxième fois", async () => {
    const n = await creerMonde(p);
    const joue = await jeuDe(n, n.notion, ["Un quart de huit ?", "La moitié de dix ?"]);
    const hier = dans(-1);
    await joue(n.ana, hier, [false, true, false, true, false, false], n.classeA);
    await joue(n.ben, hier, oui(6), n.classeB);
    await joue(n.cleo, hier, non(6), n.classeA);
    await joue(n.ana, hier, non(20)); // à la maison : ne regarde pas la classe
    await p.db.insert(t.studentInsights).values({ studentId: n.cleo, classId: n.classeA, body: "Ancienne phrase." });
    const lire = () => p.db.select().from(t.studentInsights).where(inArray(t.studentInsights.studentId, [n.ana, n.ben, n.cleo])).orderBy(t.studentInsights.studentId);
    await analyser(new Date());
    const avant = await lire();
    expect(avant.map((x) => [x.studentId, x.body])).toEqual([
      [n.ana, "Fractions : 2 sur 6 du premier coup. Question souvent ratée : « Un quart de huit ? »."],
      [n.ben, "Rien de bloquant : au moins 75 % du premier coup partout où il y a assez de réponses."],
    ].sort((x, y) => (x[0]! < y[0]! ? -1 : 1)));
    const semaines = () => compter("skill_history", "student_id = $1", [n.ana]);
    // Une notion et la moyenne, en classe et à la maison.
    expect(await semaines()).toBe(4);
    expect(await analyser(new Date())).toMatchObject({ phrases: 0, effacees: 0 });
    expect(await lire()).toEqual(avant);
    expect(await semaines()).toBe(4);
    // Le parent retire le partage : la phrase s'efface la nuit suivante.
    const [v] = await p.db.select({ id: t.consents.versionId }).from(t.consents).where(eq(t.consents.studentId, n.ana)).limit(1);
    await p.db.insert(t.consents).values({ studentId: n.ana, scope: "partage", granted: false, versionId: v!.id, signerName: "Parent" });
    await analyser(new Date());
    expect((await lire()).map((x) => x.studentId)).toEqual([n.ben]);
  });
});

describe("relance des accords", () => {
  it("écrit une fois aux parents silencieux depuis sept jours, jamais après trois semaines", async () => {
    const n = await creerMonde(p);
    const [v] = await p.db.select({ id: t.consents.versionId }).from(t.consents).where(eq(t.consents.studentId, n.ana)).limit(1);
    const demande = (studentId: string, nom: string, sentAt: Date) => ({ studentId, versionId: v!.id, parentEmail: n.courriel(nom), tokenHash: `${nom}-${n.marque}`, sentAt, expiresAt: dans(20) });
    await p.db.insert(t.consentRequests).values([demande(n.ana, "mur", dans(-8)), demande(n.ben, "recent", dans(-5)), demande(n.cleo, "ancien", dans(-22))]);
    const passer = async () => (await relancerAccords()).envoyer();
    await passer();
    const recus = () => ["mur", "recent", "ancien"].map((x) => courrielsDe(n.courriel(x)).length);
    expect(recus()).toEqual([1, 0, 0]);
    expect(await compter("consent_requests", "token_hash = $1", [`mur-${n.marque}`])).toBe(0); // un nouveau lien
    expect(await passer()).toBe(0);
    expect(recus()).toEqual([1, 0, 0]);
  });
});

describe("état du service", () => {
  it("écrit ce qui est mesuré, et rien d'autre", async () => {
    await p.db.delete(t.serviceChecks);
    expect(await mesurerServices()).toMatchObject({ mesures: 4, pannes: 0 });
    await mesurerServices();
    expect((await p.db.select({ s: t.serviceChecks.service }).from(t.serviceChecks)).map((x) => x.s).sort()).toEqual(["connexion", "exports", "jeux", "paiements"]);
    await mesurerServices({ jeux: { nom: "Jeux", position: 0, public: true, sondes: [async () => 1, () => Promise.reject(new Error("panne"))] } });
    expect((await p.db.select().from(t.serviceChecks).where(eq(t.serviceChecks.service, "jeux")))[0]!.status).toBe("en_panne");
    // Un seul format cassé, ou un fichier vide, suffit à le voir.
    await expect(essayerExports({ ...FABRIQUES, pptx: () => Promise.reject(new Error("panne")) })).rejects.toThrow();
    await expect(essayerExports({ ...FABRIQUES, pdf: async () => ({ contenu: new Uint8Array(), pages: 1 }) })).rejects.toThrow("pdf");
  });
});

describe("ligues", () => {
  it("ouvre, nomme les finalistes, ferme, et ne donne un titre qu'après une personne", async () => {
    const n = await creerMonde(p);
    // Un samedi de finale, dans le passé : toute l'horloge est donnée à la tâche.
    const { jour } = momentLocal(dans(-3));
    const [debut, finale, fin] = [instantLocal(decalerJour(jour, -14), 0), instantLocal(jour, 14 * 60), instantLocal(jour, 15 * 60)];
    const [tournoi, ligue] = [uuidV7(), uuidV7()];
    await p.db.insert(t.tournaments).values({ id: tournoi, name: `Coupe ${n.marque}`, gameId: n.jeu, status: "programme", startsAt: debut, endsAt: fin, finalAt: finale });
    await p.db.insert(t.leagues).values({ id: ligue, tournamentId: tournoi, grade: 4 });
    // Le parent de Cléo accepte, puis retire son accord : ses parties ne comptent plus.
    const [v] = await p.db.select({ id: t.consents.versionId }).from(t.consents).where(eq(t.consents.studentId, n.cleo)).limit(1);
    const accord = (granted: boolean) => p.db.insert(t.consents).values({ studentId: n.cleo, scope: "tournois", granted, versionId: v!.id, signerName: "Parent" });
    await accord(true);
    await p.db.insert(t.tournamentEntries).values([n.ana, n.ben, n.cleo].map((studentId, i) => ({ leagueId: ligue, studentId, pseudo: `P${i}-${n.marque}` })));
    await accord(false);
    const partie = (studentId: string, le: Date, points: number, plus: object = {}) =>
      p.db.insert(t.attempts).values({ studentId, gameId: n.jeu, gameVersionId: n.version, context: "tournoi", tournamentId: tournoi, maxPoints: 100, itemCount: 10, status: "terminee", startedAt: le, finishedAt: new Date(le.getTime() + 60_000), durationSeconds: 60, points, ...plus });
    const etat = async () => (await p.db.select().from(t.tournaments).where(eq(t.tournaments.id, tournoi)))[0]!.status;
    const titres = () => p.db.select().from(t.titles).where(eq(t.titles.tournamentId, tournoi));
    const finalistes = async () => (await p.db.select().from(t.tournamentEntries).where(and(eq(t.tournamentEntries.leagueId, ligue), eq(t.tournamentEntries.finalist, true)))).map((x) => x.studentId).sort();
    const alertes = () => compter("notifications", "dedupe_key like $1", [`%${ligue}%`]);

    await suivreLigues(debut);
    expect(await etat()).toBe("ouvert");
    const semaine = instantLocal(decalerJour(jour, -10), 600);
    await partie(n.ana, semaine, 80);
    await partie(n.ben, semaine, 90);
    await partie(n.cleo, semaine, 100);
    await suivreLigues(instantLocal(decalerJour(jour, -1), 600));
    expect(await finalistes()).toEqual([]);
    const matin = instantLocal(jour, 60);
    await suivreLigues(matin);
    await suivreLigues(matin);
    expect(await finalistes()).toEqual([n.ana, n.ben].sort());
    expect(await alertes()).toBe(2);

    await partie(n.ana, new Date(finale.getTime() + 60_000), 100, { checkStatus: "a_verifier" });
    await partie(n.ben, new Date(finale.getTime() + 60_000), 70);
    await suivreLigues(new Date(finale.getTime() + 120_000));
    expect(await etat()).toBe("ouvert");
    await suivreLigues(fin);
    expect(await etat()).toBe("termine");
    expect(await titres()).toEqual([]);
    const entree = (id: string) => and(eq(t.tournamentEntries.leagueId, ligue), eq(t.tournamentEntries.studentId, id));
    expect((await p.db.select().from(t.tournamentEntries).where(entree(n.ana)))[0]).toMatchObject({ checkStatus: "a_verifier", checkReason: "score_inhabituel" });
    // Une seule des deux vérifications est faite : personne n'est annoncé.
    await p.db.update(t.tournamentEntries).set({ checkStatus: "valide" }).where(entree(n.ben));
    await suivreLigues(fin);
    expect(await titres()).toEqual([]);
    await p.db.update(t.tournamentEntries).set({ checkStatus: "valide" }).where(entree(n.ana));
    await suivreLigues(fin);
    await suivreLigues(fin);
    expect((await titres()).map((x) => [x.studentId, x.label])).toEqual([[n.ana, `Médaille d'or : Coupe ${n.marque}`]]);
    expect(await alertes()).toBe(3);
  });
});

describe("chiffres du jour", () => {
  it("compte la veille, laisse vide ce qui ne se mesure pas, et remplace au lieu d'ajouter", async () => {
    const n = await creerMonde(p);
    const veille = decalerJour(momentLocal(new Date()).jour, -1);
    const joue = await jeuDe(n, n.notion, ["1"]);
    const jours = async () => (await p.db.select().from(t.metricsDaily).where(eq(t.metricsDaily.day, veille)).orderBy(t.metricsDaily.metric, t.metricsDaily.dimension)).map((x) => [x.metric, x.dimension, x.value]);
    await p.db.insert(t.metricsDaily).values([{ day: veille, metric: "ia_lignes_gardees_pourcent", value: 12 }, { day: veille, metric: "ia_secondes_par_jeu", value: 9 }]).onConflictDoNothing();
    const attendu = await compter("attempts", "status = 'terminee' and (finished_at at time zone 'America/Toronto')::date = $1::date", [veille]);
    const r = await mesurerJour(new Date());
    expect(r).toMatchObject({ jour: veille, jours: 7 });
    const avant = await jours();
    const lire = (l: typeof avant, m: string, d = "") => l.find((x) => x[0] === m && x[1] === d)?.[2];
    expect(lire(avant, "parties_jouees")).toBe(attendu);
    expect(lire(avant, "eleves")).toBe(await compter("students", "erase_by is null", []));
    expect(lire(avant, "ia_lignes_gardees_pourcent")).toBe(12); // écrit par quelqu'un d'autre : intouché
    expect(lire(avant, "ia_secondes_par_jeu")).toBeUndefined(); // aucune IA encore : pas de zéro inventé
    await mesurerJour(new Date());
    expect(await jours()).toEqual(avant);
    // Une partie arrivée en retard, une licence neuve : la nuit refaite corrige.
    await joue(n.ben, instantLocal(veille, 12 * 60), oui(1));
    await p.db.insert(t.licences).values({ schoolId: n.ecole, seats: 100, pricePerSeatCents: 1200, startsOn: decalerJour(veille, -10), endsOn: decalerJour(veille, 20), status: "active" });
    await mesurerJour(new Date());
    const apres = await jours();
    const ecart = (m: string, d = "") => Number(lire(apres, m, d) ?? 0) - Number(lire(avant, m, d) ?? 0);
    expect([ecart("parties_jouees"), ecart("ecoles_abonnees"), ecart("ecoles_abonnees", "QC"), ecart("revenu_ecoles_cents"), ecart("revenu_mensuel_cents"), ecart("licences_a_renouveler")]).toEqual([1, 1, 1, 10_000, 10_000, 1]);
  });
});
