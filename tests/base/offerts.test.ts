// Un abonnement offert par l'administration : ce qu'il ouvre, qui le donne, quand il finit, et tout ce qu'il ne touche pas.
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ajouterJours, jourIso } from "@/i18n/dates-prof";
import { offrirAbonnement, offrirLicenceEcole, prolongerLicence, retirerAbonnement } from "@/server/actions/administration";
import { lireFiche } from "@/server/admin/comptes";
import { avecAdulte, avecEquipe, avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import { droits } from "@/server/paiement/droits";
import { outils } from "@/server/paiement/essai";
import { lireAbonnement } from "@/server/paiement/lectures";
import { finDe, lireFin } from "@/server/paiement/offerts";
import { ajouterClasse } from "@/server/prof-a/classes";
import { EXPORTS_GRATUITS, lireOffre } from "@/server/prof-b/offre";
import { mesurerJour } from "@/server/taches/mesures";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { abonner, brancher, etat, personne } from "./paiement-aide";
import { equipeConnectee } from "./sessions";
import type { Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let admin: Visiteur;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  outils.vider();
  brancher();
  admin = (await equipeConnectee(m.courriel("admin"))).v;
});
beforeEach(async () => void (await p.db.delete(t.rateLimits)));
afterAll(() => p.fermer());

const o = t.offeredPlans;
const motif = "Essai avec une école pilote";
const aujourdhui = () => jourIso(new Date());
const enseignant = () => personne(p, { spaces: ["enseignant"] });
const parent = () => personne(p, { spaces: ["famille"] });
const lus = (userId: string, le = new Date()) => avecSysteme("droits d'essai", (tx) => droits(tx, { userId }, le));
const prof = <T>(userId: string, f: (tx: Tx) => Promise<T>) => avecAdulte({ userId, espace: "enseignant" }, f);
const offrir = async (compte: string, plus: Record<string, unknown> = {}) => ((await admin.action(offrirAbonnement, { compte, offre: "pro", duree: "un_mois", motif, ...plus })).reponse as { etat: string; donnees?: { etat: string; id?: string; fin?: string } }) ?? {};
const donne = async (compte: string, plus: Record<string, unknown> = {}) => {
  const r = await offrir(compte, plus);
  if (r.donnees?.etat !== "offert") throw new Error(JSON.stringify(r));
  return r.donnees as { id: string; fin: string };
};
const reponse = (r: { reponse: unknown }) => (r.reponse as { donnees?: { etat: string } }).donnees?.etat ?? (r.reponse as { etat: string }).etat;
const lignes = (userId: string) => p.db.select().from(o).where(eq(o.userId, userId));

describe("la durée", () => {
  it.each([
    ["2027-01-05", 1, "2027-02-04"],
    ["2027-01-31", 1, "2027-02-28"],
    ["2027-01-29", 1, "2027-02-28"],
    ["2027-01-01", 12, "2027-12-31"],
    ["2026-11-30", 3, "2027-02-28"],
    ["2028-02-29", 12, "2029-02-28"],
    ["2026-12-31", 1, "2027-01-30"],
  ])("offert le %s pour %i mois : jusqu'au %s compris", (debut, mois, fin) => expect(finDe(debut, mois)).toBe(fin));
  it("une date passée, ou à plus de trois ans, est refusée", () => {
    expect(lireFin("2027-01-05", "date", "2027-01-04")).toBeNull();
    expect(lireFin("2027-01-05", "date", "2027-01-05")).toBe("2027-01-05");
    expect(lireFin("2027-01-05", "date", "2072-01-05")).toBeNull();
    expect(lireFin("2027-01-05", "date", null)).toBeNull();
  });
});

describe("offrir", () => {
  it("ouvre l'offre Pro tout de suite, sans client, abonnement, facture ni courriel", async () => {
    const u = await enseignant();
    const ouvre = () => prof(u, (tx) => lireOffre(tx, { userId: u }, new Date()));
    expect(await ouvre()).toMatchObject({ genre: "gratuite", exports: { max: EXPORTS_GRATUITS }, offert: null });
    const [envois] = await p.db.select({ n: sql<number>`count(*)::int` }).from(t.emailLog);
    const { fin } = await donne(u);
    expect(fin).toBe(finDe(aujourdhui(), 1));
    const apres = await ouvre();
    expect(apres).toMatchObject({ genre: "pro", exports: { max: null }, abonnement: null, offert: fin });
    expect(apres.jeux.max).toBe(apres.jeuxPro);
    expect(await etat(p, u)).toEqual({ client: null, abonnements: [], factures: [] });
    expect((await p.db.select({ n: sql<number>`count(*)::int` }).from(t.emailLog))[0]).toEqual(envois);
    const vue = await prof(u, (tx) => lireAbonnement(tx, { userId: u }, "pro", new Date()));
    expect(vue).toMatchObject({ abonnement: null, carte: null, recus: [], bientot: false });
    expect(vue.offert).toMatch(/^\d{1,2}(er)? \S+ \d{4}$/);
    expect(JSON.stringify(vue)).not.toMatch(/\$|pilote/);
    expect(await p.db.select({ a: t.auditLog.action, r: t.auditLog.reason, apres: t.auditLog.after }).from(t.auditLog).where(and(eq(t.auditLog.targetId, u), eq(t.auditLog.actorId, m.admin)))).toEqual([{ a: "abonnement_offert", r: motif, apres: { offre: "pro", fin } }]);
  });
  it("ne change aucun chiffre de revenu ni d'abonnés", async () => {
    const mesures = async () => {
      await mesurerJour(new Date());
      const l = await p.db.select().from(t.metricsDaily).where(inArray(t.metricsDaily.metric, ["revenu_mensuel_cents", "revenu_pro_cents", "revenu_familles_cents", "familles_abonnees", "paiements_en_echec"]));
      return l.map((x) => `${x.day} ${x.metric} ${x.dimension} ${x.value}`).sort();
    };
    const avant = await mesures();
    expect(avant.length).toBeGreaterThan(4);
    await donne(await enseignant());
    await donne(await parent(), { offre: "famille" });
    expect(await mesures()).toEqual(avant);
  });
  it("deux clics au même instant donnent un seul cadeau, et les deux offres vont ensemble", async () => {
    const u = await personne(p, { spaces: ["enseignant", "famille"] });
    const r = await Promise.all([offrir(u), offrir(u), offrir(u, { duree: "un_an" })]);
    expect(r.map((x) => x.donnees?.etat).sort()).toEqual(["deja", "deja", "offert"]);
    await donne(u, { offre: "famille" });
    expect(await lignes(u)).toHaveLength(2);
    expect(await lus(u)).toMatchObject({ enseignant: "pro", famille: "famille", pro: null, abonnementFamille: null });
  });
  it("l'équipe ne s'en offre pas, un compte fermé n'en reçoit pas, et l'offre doit servir à ce compte", async () => {
    expect((await offrir(m.admin)).donnees?.etat).toBe("equipe");
    expect((await offrir(m.support)).donnees?.etat).toBe("equipe");
    expect((await offrir(await personne(p, { spaces: ["enseignant"], status: "suspendu" }))).donnees?.etat).toBe("ferme");
    expect((await offrir(await parent())).donnees?.etat).toBe("espace");
    expect((await offrir(await enseignant(), { duree: "date", date: "2020-01-01" })).donnees?.etat).toBe("date");
    for (const faux of [{ motif: "ab" }, { motif: "" }, { duree: "toujours" }, { duree: "date", date: "" }, { duree: "date", date: "2027-02-31" }, { offre: "ecole" }]) expect((await offrir(await enseignant(), faux)).etat).toBe("invalide");
  });
  it("un code de plus de dix minutes ne suffit pas", async () => {
    const u = await enseignant();
    await p.db.update(t.sessions).set({ mfaAt: dans(-0.02) }).where(eq(t.sessions.userId, m.admin));
    expect((await offrir(u)).etat).toBe("confirmation");
    await p.db.update(t.sessions).set({ mfaAt: new Date() }).where(eq(t.sessions.userId, m.admin));
    expect(await lignes(u)).toEqual([]);
  });
});

describe("finir", () => {
  it("le dernier jour compte en entier à Toronto ; le lendemain, l'offre redevient gratuite et le travail reste", async () => {
    const u = await enseignant();
    const { id } = await donne(u);
    const classe = async (nom: string) => (await prof(u, (tx) => ajouterClasse(tx, { userId: u } as never, { nom, annee: 4, matieres: ["francais"], programme: "QC" }))).etat;
    expect([await classe("Première"), await classe("Deuxième")]).toEqual(["creee", "creee"]);
    await p.db.update(o).set({ startsOn: "2027-01-05", endsOn: "2027-02-04" }).where(eq(o.id, id));
    // 23 h 59 à Toronto le 4 février, puis minuit.
    expect((await lus(u, new Date("2027-02-05T04:59:00Z"))).enseignant).toBe("pro");
    expect((await lus(u, new Date("2027-02-05T05:00:00Z"))).enseignant).toBe("gratuite");
    expect((await lus(u, new Date("2027-01-05T04:59:00Z"))).enseignant).toBe("gratuite");
    const mes = await p.db.select({ id: t.classTeachers.classId }).from(t.classTeachers).where(eq(t.classTeachers.userId, u));
    expect(mes).toHaveLength(2);
    // Les deux classes restent. Une troisième demande une offre.
    await p.db.update(o).set({ startsOn: "2026-01-05", endsOn: "2026-02-04" }).where(eq(o.id, id));
    expect(await classe("Troisième")).toBe("limite");
  });
  it("un cadeau fini laisse la place à un autre", async () => {
    const u = await enseignant();
    const { id } = await donne(u);
    const jour = aujourdhui();
    await p.db.update(o).set({ startsOn: ajouterJours(jour, -40), endsOn: ajouterJours(jour, -1) }).where(eq(o.id, id));
    expect((await lus(u)).offerts.pro).toBeNull();
    // Déjà fini : il n'y a plus rien à retirer.
    expect(reponse(await admin.action(retirerAbonnement, { cadeau: id, motif }))).toBe("deja");
    await donne(u, { duree: "trois_mois" });
    const l = await lignes(u);
    expect(l.map((x) => [x.closedAt !== null, x.withdrawnAt])).toEqual(expect.arrayContaining([[true, null], [false, null]]));
  });
  it("le retrait ferme l'accès tout de suite, une seule fois, et se note au journal", async () => {
    const u = await parent();
    const { id, fin } = await donne(u, { offre: "famille" });
    const r = await Promise.all([admin.action(retirerAbonnement, { cadeau: id, motif: "Fin de l'essai" }), admin.copie().action(retirerAbonnement, { cadeau: id, motif: "Fin de l'essai" })]);
    expect(r.map(reponse).sort()).toEqual(["deja", "retire"]);
    expect((await lus(u)).famille).toBe("gratuite");
    expect(await lignes(u)).toEqual([expect.objectContaining({ withdrawnBy: m.admin, offeredBy: m.admin, reason: motif })]);
    expect(await p.db.select({ r: t.auditLog.reason, avant: t.auditLog.before }).from(t.auditLog).where(and(eq(t.auditLog.targetId, u), eq(t.auditLog.action, "abonnement_offert_retire")))).toEqual([{ r: "Fin de l'essai", avant: { offre: "famille", fin } }]);
    await donne(u, { offre: "famille" });
  });
  it("un compte effacé emporte son cadeau, et le cadeau n'empêche rien", async () => {
    const u = await parent();
    await donne(u, { offre: "famille" });
    await p.db.update(t.users).set({ status: "ferme", eraseBy: dans(-1) }).where(eq(t.users.id, u));
    expect(await avecSysteme("essai", async (tx) => (await tx.execute<{ ok: boolean }>(sql`select app.effacer_compte(${u}::uuid) as ok`)).rows[0]!.ok)).toBe(true);
    expect(await lignes(u)).toEqual([]);
  });
});

describe("payer, ou avoir une école", () => {
  it("un abonnement payé passe avant ; quand il finit, le cadeau reste jusqu'à sa date", async () => {
    const u = await enseignant();
    const { id } = await donne(u, { duree: "un_an" });
    await abonner(u, { offre: "pro" });
    const d = await lus(u);
    expect(d).toMatchObject({ enseignant: "pro", pro: { offre: "pro", cents: 899 }, offerts: { pro: { id } } });
    const vue = () => prof(u, (tx) => lireAbonnement(tx, { userId: u }, "pro", new Date()));
    expect(await vue()).toMatchObject({ offert: null, abonnement: { etat: { genre: "actif" } } });
    expect((await etat(p, u)).factures).toHaveLength(1);
    // Retirer le cadeau ne touche pas ce qui est payé.
    const fiche = await avecEquipe({ userId: m.admin }, (tx) => lireFiche(tx, { userId: m.admin, roles: ["administration"] } as never, u));
    expect(fiche.abonnement).toMatchObject({ lignes: [{ offre: "pro", etat: "paye" }], retirer: [{ id }], offrir: null });
    await p.db.update(t.subscriptions).set({ status: "arrete", endedAt: new Date() }).where(eq(t.subscriptions.id, d.pro!.id));
    expect(await vue()).toMatchObject({ abonnement: null, offert: expect.any(String) });
    expect((await lus(u)).enseignant).toBe("pro");
  });
  it("la licence de l'école passe avant un cadeau", async () => {
    const u = await enseignant();
    await donne(u);
    const ecole = uuidV7();
    await p.db.insert(t.schools).values({ id: ecole, name: "École du cadeau", province: "QC", status: "active" });
    await p.db.insert(t.memberships).values({ userId: u, schoolId: ecole, role: "enseignant", status: "actif" });
    expect((await lus(u)).enseignant).toBe("pro");
    await p.db.insert(t.licences).values({ schoolId: ecole, seats: 10, pricePerSeatCents: 500, startsOn: ajouterJours(aujourdhui(), -1), endsOn: ajouterJours(aujourdhui(), 30), status: "active" });
    expect((await lus(u)).enseignant).toBe("ecole");
    expect((await prof(u, (tx) => lireAbonnement(tx, { userId: u }, "pro", new Date()))).offert).toBeNull();
  });
});

describe("une école", () => {
  it("sans licence en reçoit une, une seule fois, sans facture ni revenu, et ses enseignants ont l'offre complète", async () => {
    const [u, ecole] = [await enseignant(), uuidV7()];
    await p.db.insert(t.schools).values({ id: ecole, name: "École pilote", province: "ON", status: "active" });
    await p.db.insert(t.memberships).values({ userId: u, schoolId: ecole, role: "enseignant", status: "actif" });
    const chiffres = async () => {
      await mesurerJour(new Date());
      return (await p.db.select().from(t.metricsDaily).where(inArray(t.metricsDaily.metric, ["ecoles_abonnees", "revenu_ecoles_cents", "revenu_mensuel_cents"]))).map((x) => `${x.day} ${x.metric} ${x.dimension} ${x.value}`).sort();
    };
    const avant = await chiffres();
    const d = { ecole, eleves: "120", duree: "un_an", motif };
    const r = await Promise.all([admin.action(offrirLicenceEcole, d), admin.copie().action(offrirLicenceEcole, d)]);
    expect(r.map(reponse).sort()).toEqual(["deja", "offerte"]);
    expect((await lus(u)).enseignant).toBe("ecole");
    expect(await p.db.select({ places: t.licences.seats, prix: t.licences.pricePerSeatCents, etat: t.licences.status }).from(t.licences).where(eq(t.licences.schoolId, ecole))).toEqual([{ places: 120, prix: 0, etat: "active" }]);
    expect(await p.db.select().from(t.billingCustomers).where(eq(t.billingCustomers.schoolId, ecole))).toEqual([]);
    expect(await chiffres()).toEqual(avant);
    // Ensuite, elle se prolonge avec le geste qui existait déjà.
    expect(reponse(await admin.action(prolongerLicence, { ecole, motif }))).toBe("prolongee");
    for (const faux of [{ eleves: "0" }, { eleves: "" }, { duree: "date", date: "" }]) expect(reponse(await admin.action(offrirLicenceEcole, { ...d, ...faux }))).toBe("invalide");
  });
});

describe("les portes de la base", () => {
  const refuse = async (f: Promise<unknown>) => {
    await expect(f).rejects.toThrow();
  };
  const ligne = (userId: string, offeredBy: string) => ({ userId, plan: "pro" as const, startsOn: aujourdhui(), endsOn: ajouterJours(aujourdhui(), 5), reason: "Contournement", offeredBy });
  it("seule l'administration écrit : ni le support, ni la finance, ni la personne, ni une tâche, ni un élève", async () => {
    const u = await enseignant();
    for (const r of [m.support, m.finance, m.relecture]) await refuse(avecEquipe({ userId: r }, (tx) => tx.insert(o).values(ligne(u, r))));
    await refuse(prof(u, (tx) => tx.insert(o).values(ligne(u, u))));
    await refuse(prof(m.admin, (tx) => tx.insert(o).values(ligne(u, m.admin))));
    await refuse(avecSysteme("essai", (tx) => tx.insert(o).values(ligne(u, m.admin))));
    // L'administration elle-même : pas pour soi, pas pour un collègue, pas au nom d'un autre.
    for (const l of [ligne(m.admin, m.admin), ligne(m.support, m.admin), ligne(u, m.support)]) await refuse(avecEquipe({ userId: m.admin }, (tx) => tx.insert(o).values(l)));
    expect(await lignes(u)).toEqual([]);
  });
  it("un cadeau ne se prolonge pas, ne revient pas et ne se ferme pas en silence", async () => {
    const u = await enseignant();
    const { id } = await donne(u);
    const changer = (qui: string, v: Partial<typeof o.$inferInsert>) => avecEquipe({ userId: qui }, (tx) => tx.update(o).set(v).where(eq(o.id, id)).returning({ id: o.id }));
    await refuse(changer(m.admin, { endsOn: "2029-01-01" }));
    await refuse(changer(m.admin, { userId: m.anne }));
    await refuse(changer(m.admin, { closedAt: new Date() }));
    await refuse(changer(m.admin, { closedAt: new Date(), withdrawnAt: new Date(), withdrawnBy: m.support }));
    for (const r of [m.support, m.finance, m.relecture]) expect(await changer(r, { closedAt: new Date(), withdrawnAt: new Date(), withdrawnBy: r })).toEqual([]);
    expect(await prof(u, (tx) => tx.update(o).set({ closedAt: new Date() }).where(eq(o.id, id)).returning({ id: o.id }))).toEqual([]);
    await refuse(avecEquipe({ userId: m.admin }, (tx) => tx.delete(o).where(eq(o.id, id))));
    expect((await changer(m.admin, { closedAt: new Date(), withdrawnAt: new Date(), withdrawnBy: m.admin })).length).toBe(1);
    expect(await changer(m.admin, { closedAt: null, withdrawnAt: null, withdrawnBy: null })).toEqual([]);
  });
  it("chacun lit les siens ; le support lit sans pouvoir offrir ; la finance et la relecture ne voient rien", async () => {
    const [u, autre] = [await enseignant(), await enseignant()];
    const { id } = await donne(u);
    const voir = (tx: Tx) => tx.select({ id: o.id }).from(o).where(eq(o.id, id));
    expect(await prof(u, voir)).toHaveLength(1);
    for (const x of [autre, m.anne, m.direction]) expect(await prof(x, voir)).toEqual([]);
    for (const [r, n] of [[m.admin, 1], [m.support, 1], [m.finance, 0], [m.relecture, 0]] as const) expect(await avecEquipe({ userId: r }, voir)).toHaveLength(n);
    const fiche = await avecEquipe({ userId: m.support }, (tx) => lireFiche(tx, { userId: m.support, roles: ["support"] } as never, u));
    expect(fiche.abonnement).toMatchObject({ lignes: [{ etat: "offert" }], retirer: [], offrir: null });
    // Un administrateur qui ouvre son propre espace ne voit pas ceux des autres.
    expect(await prof(m.admin, voir)).toEqual([]);
  });
});
