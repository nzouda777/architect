// Chaque cas de `docs/paiement.md`, joué sur le double local de Stripe et la vraie base. Les messages passent par la vraie route, signés.
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { avecAdulte, avecSysteme, t, uuidV7 } from "@/server/db";
import { apercuAnnuel, arreter, arreterPourFermeture, passerAnnuel, preparerAbonnement, reprendre, suivreSession } from "@/server/paiement/abonnement";
import { finirSessionCarte, preparerCarte } from "@/server/paiement/carte";
import { droits } from "@/server/paiement/droits";
import { confirmerEssai, ecrireMessage, outils, signer } from "@/server/paiement/essai";
import { passerelleOuverte } from "@/server/paiement/passerelle";
import { rappelsAEnvoyer } from "@/server/paiement/rappels";
import { controler, rattraper } from "@/server/paiement/rattrapage";
import { lireRecu } from "@/server/paiement/recus";
import { arreterPourEcole, reserver, transmettre } from "@/server/paiement/remboursements";
import { synchroniser } from "@/server/paiement/synchroniser";
import { avecEquipe } from "@/server/db";
import { effacerComptes } from "@/server/taches/effacement";
import { mesurerServices } from "@/server/taches/service";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { abonner, brancher, debrancher, demande, etat, personne, recevoir } from "./paiement-aide";

let p: Proprietaire;
let m: Monde;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
});
beforeEach(() => {
  outils.vider();
  brancher();
});
afterAll(() => p.fermer());
const droitsDe = (userId: string, le = outils.maintenant()) => avecSysteme("droits d'essai", (tx) => droits(tx, { userId }, le));
const messages = () => p.db.select().from(t.stripeEvents);
const jours = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86_400_000);

describe("montants d'exemple, au cent près", () => {
  it.each([
    ["famille", "QC", 699, 35, 70, 0, 804],
    ["pro", "QC", 899, 45, 90, 0, 1034],
    ["famille", "ON", 699, 0, 0, 91, 790],
    ["famille", "NB", 699, 0, 0, 105, 804],
    ["famille", "AB", 699, 35, 0, 0, 734],
    ["famille", "BC", 699, 35, 49, 0, 783],
  ] as const)("%s, %s : %i + %i + %i + %i = %i", async (offre, province, subtotalCents, gstCents, qstCents, hstCents, totalCents) => {
    const u = await personne(p);
    const r = await abonner(u, { offre, province });
    expect(r.devis.total).toBe(totalCents);
    expect((await etat(p, u)).factures).toEqual([expect.objectContaining({ subtotalCents, creditCents: 0, discountCents: 0, gstCents, qstCents, pstCents: province === "QC" ? 0 : qstCents, hstCents, totalCents, status: "payee", province, cardLast4: "4242" })]);
    // La TVQ et la TVP ont chacune leur nom sur le reçu, et le reçu tombe juste.
    const recu = await avecAdulte({ userId: u, espace: offre === "pro" ? "enseignant" : "famille" }, async (tx) => lireRecu(tx, { userId: u }, (await etat(p, u)).factures[0]!.number));
    expect(recu!.taxes.map((x) => x.nom.split(" ")[0])).toEqual([gstCents && "TPS", hstCents && "TVH", qstCents && (province === "QC" ? "TVQ" : "TVP")].filter(Boolean));
  });
});

describe("la vérité vient du serveur", () => {
  it("préparer un paiement n'ouvre rien ; un message signé ouvre l'accès", async () => {
    const u = await personne(p);
    expect((await preparerAbonnement(u, demande())).etat).toBe("prete");
    expect((await droitsDe(u)).famille).toBe("gratuite");
    await abonner(u);
    expect(await droitsDe(u)).toMatchObject({ famille: "famille", enseignant: "gratuite" });
    const e = await etat(p, u);
    expect(e.abonnements).toEqual([expect.objectContaining({ status: "actif", plan: "famille", interval: "mois", priceCents: 699 })]);
    expect(e.factures[0]!.number).toMatch(/^ARC-\d{4}-\d{5}$/);
  });
  it("signature absente, fausse, d'un autre secret, trop vieille, ou corps changé : refusés, sans trace", async () => {
    const texte = ecrireMessage({ id: "evt_pirate", type: "invoice.paid", created: 1, objet: { object: "invoice", id: "in_x", customer: "cus_x" } });
    const bonne = signer(texte);
    expect(await recevoir(texte, null)).toBe(400);
    expect(await recevoir(texte, "t=1,v1=abc")).toBe(400);
    expect(await recevoir(texte, signer(texte, "whsec_un_autre_secret"))).toBe(400);
    expect(await recevoir(texte, signer(texte, undefined, Math.floor(Date.now() / 1000) - 3600))).toBe(400);
    expect(await recevoir(`${texte} `, bonne)).toBe(400);
    expect((await messages()).filter((x) => x.id === "evt_pirate")).toEqual([]);
    expect(await recevoir(texte, bonne)).toBe(200);
    expect((await messages()).find((x) => x.id === "evt_pirate")).toMatchObject({ status: "traite", effect: "Client inconnu" });
  });
  it("message en double : un seul effet, un seul reçu", async () => {
    const u = await personne(p);
    await abonner(u);
    const avant = (await etat(p, u)).factures;
    for (const e of [...outils.evenements(), ...outils.evenements()]) expect(await recevoir(ecrireMessage(e), signer(ecrireMessage(e)))).toBe(200);
    expect((await etat(p, u)).factures).toEqual(avant);
  });
  it("le même message quatre fois au même instant : une ligne, un reçu", async () => {
    debrancher();
    const u = await personne(p);
    await abonner(u);
    const e = ecrireMessage(outils.evenements()[0]!);
    await Promise.all([1, 2, 3, 4].map(() => recevoir(e, signer(e))));
    expect((await etat(p, u)).factures).toHaveLength(1);
    expect((await messages()).filter((x) => x.id === outils.evenements()[0]!.id)).toHaveLength(1);
  });
  it("messages dans le désordre, tous à la fois : l'état final est le bon", async () => {
    debrancher();
    const u = await personne(p);
    await abonner(u);
    await synchroniser((await etat(p, u)).client!.stripeCustomerId!);
    await arreter(u, "famille", null);
    await reprendre(u, "famille");
    await arreterPourFermeture(u);
    await outils.attendre();
    await Promise.all([...outils.evenements()].reverse().map((e) => recevoir(ecrireMessage(e), signer(ecrireMessage(e)))));
    const e = await etat(p, u);
    expect(e.abonnements).toEqual([expect.objectContaining({ status: "arrete" })]);
    expect(e.factures).toHaveLength(1);
    expect((await droitsDe(u)).famille).toBe("gratuite");
  });
  it("message perdu : l'accès attend, puis la tâche le rattrape ; rejouée, elle ne change rien", async () => {
    debrancher();
    const u = await personne(p);
    await abonner(u);
    expect((await droitsDe(u)).famille).toBe("gratuite");
    const r = await rattraper();
    expect(r).toMatchObject({ perdus: 3, echecs: 0 });
    expect((await droitsDe(u)).famille).toBe("famille");
    expect(await rattraper()).toMatchObject({ perdus: 0, echecs: 0 });
    expect((await etat(p, u)).factures).toHaveLength(1);
  });
  it("Stripe en panne pendant le traitement : le message reste à reprendre", async () => {
    debrancher();
    const u = await personne(p);
    await abonner(u);
    const e = outils.evenements()[0]!;
    outils.panne(true);
    expect(await recevoir(ecrireMessage(e), signer(ecrireMessage(e)))).toBe(200);
    outils.panne(false);
    expect((await messages()).find((x) => x.id === e.id)!.status).toBe("echec");
    expect((await rattraper()).repris).toBeGreaterThanOrEqual(1);
    expect((await messages()).find((x) => x.id === e.id)!.status).toBe("traite");
  });
  it("contrôle de la nuit : un renouvellement jamais annoncé est retrouvé", async () => {
    const u = await personne(p);
    await abonner(u);
    debrancher();
    outils.avancer(32);
    await outils.attendre();
    expect((await controler()).relus).toBeGreaterThanOrEqual(1);
    expect((await etat(p, u)).factures).toHaveLength(2);
  });
});

describe("payer", () => {
  it("carte refusée : rien n'est débité, aucun accès, aucun numéro de reçu ; une autre carte passe", async () => {
    const u = await personne(p);
    const r = await preparerAbonnement(u, demande());
    if (r.etat !== "prete") throw new Error(r.etat);
    expect(confirmerEssai(r.secret, "refuse", false)).toBe("refus");
    await outils.attendre();
    expect(await etat(p, u)).toMatchObject({ abonnements: [], factures: [] });
    expect(await suivreSession(u, r.session, "famille")).toEqual({ etat: "carte" });
    expect(confirmerEssai(r.secret, "accepte", false)).toBe("fini");
    await outils.attendre();
    expect((await droitsDe(u)).famille).toBe("famille");
  });
  it("3-D Secure : rien avant l'accord de la banque, l'accès après", async () => {
    const u = await personne(p);
    const r = await preparerAbonnement(u, demande());
    if (r.etat !== "prete") throw new Error(r.etat);
    expect(confirmerEssai(r.secret, "verifie", false)).toBe("verification");
    expect(outils.evenements()).toEqual([]);
    expect(confirmerEssai(r.secret, "verifie", true)).toBe("fini");
    await outils.attendre();
    expect((await etat(p, u)).factures[0]).toMatchObject({ status: "payee", cardLast4: "3155" });
  });
  it("onglet fermé pendant le paiement : l'accès s'ouvre sans le navigateur, et revenir ne refait pas payer", async () => {
    const u = await personne(p);
    await abonner(u);
    expect((await droitsDe(u)).famille).toBe("famille");
    expect(await preparerAbonnement(u, demande())).toEqual({ etat: "deja" });
  });
  it("onglet fermé et message perdu : revenir payer relit Stripe et ne refait pas payer", async () => {
    debrancher();
    const u = await personne(p);
    await abonner(u);
    expect(await preparerAbonnement(u, demande({ rythme: "an" }))).toEqual({ etat: "deja" });
    expect((await droitsDe(u)).famille).toBe("famille");
  });
  it("l'écran d'attente relit Stripe si le message tarde", async () => {
    debrancher();
    const u = await personne(p);
    const r = await abonner(u);
    expect(await suivreSession(u, r.session, "famille")).toEqual({ etat: "ok" });
    const autre = await personne(p);
    await preparerAbonnement(autre, demande());
    expect(await suivreSession(autre, r.session, "famille")).toEqual({ etat: "inconnue" });
  });
  it("double clic et deux onglets : une session, un abonnement, un paiement", async () => {
    const u = await personne(p);
    const [a, b] = await Promise.all([preparerAbonnement(u, demande()), preparerAbonnement(u, demande())]);
    if (a.etat !== "prete" || b.etat !== "prete") throw new Error("session");
    expect(a.session).toBe(b.session);
    expect([confirmerEssai(a.secret, "accepte", false), confirmerEssai(b.secret, "accepte", false)]).toEqual(["fini", "expiree"]);
    await outils.attendre();
    expect((await etat(p, u)).factures).toHaveLength(1);
  });
  it("une autre offre dans un second onglet ferme la première session", async () => {
    const u = await personne(p);
    const [a, b] = [await preparerAbonnement(u, demande()), await preparerAbonnement(u, demande({ rythme: "an" }))];
    if (a.etat !== "prete" || b.etat !== "prete") throw new Error("session");
    expect(confirmerEssai(a.secret, "accepte", false)).toBe("expiree");
    const c = await preparerAbonnement(u, demande());
    expect(c.etat === "prete" && c.session !== a.session && confirmerEssai(c.secret, "accepte", false)).toBe("fini");
  });
  it("deux abonnements malgré tout : le second est annulé et rendu en entier", async () => {
    const u = await personne(p);
    const premier = await abonner(u);
    const client = (await etat(p, u)).client!.stripeCustomerId!;
    const px = await passerelleOuverte();
    const s = await px.creerSession({ cle: uuidV7(), client, offre: "famille", rythme: "mois", promo: null, empreinte: "x", retour: "x" });
    confirmerEssai(s.secret!, "accepte", false);
    await outils.attendre();
    const e = await etat(p, u);
    expect(premier.fin).toBe("fini");
    expect(e.abonnements.map((a) => a.status).sort()).toEqual(["actif", "arrete"]);
    expect(e.factures.map((f) => f.status).sort()).toEqual(["payee", "remboursee"]);
  });
  it("code promo : inconnu, puis accepté ; la taxe suit le rabais", async () => {
    const u = await personne(p);
    expect(await preparerAbonnement(u, demande({ code: "FAUX" }))).toMatchObject({ etat: "prete", code: "inconnu", devis: { rabais: 0, total: 804 } });
    const r = await abonner(u, { code: " rentree " });
    // 699 − 140 = 559 ; 27,95 → 28 ; 55,76 → 56.
    expect(r).toMatchObject({ code: "applique", devis: { rabais: 140, total: 643 } });
    expect((await etat(p, u)).factures[0]).toMatchObject({ subtotalCents: 699, creditCents: 140, discountCents: 140, gstCents: 28, qstCents: 56, totalCents: 643 });
  });
  it("deux reçus au même instant ont deux numéros qui se suivent", async () => {
    debrancher();
    const l = await Promise.all([personne(p), personne(p), personne(p)]);
    for (const u of l) await abonner(u);
    const clients = await Promise.all(l.map(async (u) => (await etat(p, u)).client!.stripeCustomerId!));
    await Promise.all(clients.map((c) => synchroniser(c)));
    const n = (await Promise.all(l.map(async (u) => Number((await etat(p, u)).factures[0]!.number.slice(-5))))).sort((a, b) => a - b);
    expect(n).toEqual([n[0], n[0]! + 1, n[0]! + 2]);
  });
  it("service arrêté par l'équipe : aucune session", async () => {
    const u = await personne(p);
    await p.db.insert(t.platformSettings).values({ key: "arret.paiement", value: true }).onConflictDoUpdate({ target: t.platformSettings.key, set: { value: true } });
    try {
      expect(await preparerAbonnement(u, demande())).toEqual({ etat: "ferme" });
    } finally {
      await p.db.update(t.platformSettings).set({ value: false }).where(eq(t.platformSettings.key, "arret.paiement"));
    }
  });
});

describe("vivre avec son abonnement", () => {
  it("du mois à l'année : le temps non utilisé est rendu, et deux clics ne paient qu'une fois", async () => {
    const u = await personne(p);
    await abonner(u);
    const a = await apercuAnnuel(u, "famille");
    // Le même jour, tout le mois est rendu : l'exemple de la maquette.
    expect(a).toMatchObject({ etat: "pret", sousTotal: 6990, credit: 699, taxes: 943, total: 7234 });
    expect(await passerAnnuel(u, "famille", 1)).toEqual({ etat: "montant" });
    const r = await Promise.all([passerAnnuel(u, "famille", 7234), passerAnnuel(u, "famille", 7234)]);
    expect(r.map((x) => x.etat)).toContain("fait");
    await outils.attendre();
    const e = await etat(p, u);
    expect(e.abonnements).toEqual([expect.objectContaining({ interval: "an", priceCents: 6990 })]);
    expect(e.factures).toHaveLength(2);
    expect(e.factures[1]).toMatchObject({ subtotalCents: 6990, creditCents: 699, discountCents: null, gstCents: 315, qstCents: 628, totalCents: 7234 });
    expect(await apercuAnnuel(u, "famille")).toEqual({ etat: "deja" });
  });
  it("changement refusé par la banque : l'abonnement reste comme avant", async () => {
    const u = await personne(p);
    await abonner(u, {}, "echoue_ensuite");
    expect(await passerAnnuel(u, "famille", 7234)).toEqual({ etat: "refus" });
    expect((await etat(p, u)).abonnements[0]).toMatchObject({ interval: "mois", status: "actif" });
  });
  it("nouvelle carte : enregistrée sans aucun débit", async () => {
    const u = await personne(p);
    await abonner(u);
    const s = (await preparerCarte(u, "carte", "/famille/abonnement/carte"))!;
    expect(confirmerEssai(s.secret, "verifie", true)).toBe("fini");
    expect(await finirSessionCarte(s.session)).toBe("enregistree");
    await outils.attendre();
    const e = await etat(p, u);
    expect(e.client).toMatchObject({ cardLast4: "3155" });
    expect(e.factures).toHaveLength(1);
  });
  it("arrêt en fin de période, reprise avant la fin, puis fin sans perte", async () => {
    const u = await personne(p);
    await abonner(u);
    expect(await arreter(u, "famille", "prix")).toEqual({ etat: "fait" });
    let a = (await etat(p, u)).abonnements[0]!;
    expect(a).toMatchObject({ status: "actif", cancelReason: "prix" });
    expect(a.cancelAt).toEqual(a.currentPeriodEnd);
    expect((await droitsDe(u)).famille).toBe("famille");
    expect((await droitsDe(u, new Date(a.cancelAt!.getTime() + 1000))).famille).toBe("gratuite");
    await reprendre(u, "famille");
    await outils.attendre();
    a = (await etat(p, u)).abonnements[0]!;
    expect(a).toMatchObject({ cancelAt: null, cancelReason: null });
    await arreter(u, "famille", null);
    outils.avancer(32);
    await outils.attendre();
    const e = await etat(p, u);
    expect(e.abonnements[0]).toMatchObject({ status: "arrete" });
    expect(e.factures).toHaveLength(1);
    expect((await droitsDe(u)).famille).toBe("gratuite");
    // Revenir est toujours possible.
    expect((await preparerAbonnement(u, demande())).etat).toBe("prete");
  });
  it("renouvellement refusé : quatorze jours d'accès, relances à 3, 7 et 14 jours, puis le compte gratuit sans perte", async () => {
    const [u, eleve] = [m.parentAna, m.ana];
    const progres = () => p.db.select().from(t.skillProgress).where(eq(t.skillProgress.studentId, eleve));
    const avant = await progres();
    await abonner(u, {}, "echoue_ensuite");
    const fin = (await etat(p, u)).abonnements[0]!.currentPeriodEnd!;
    outils.avancer(jours(outils.maintenant(), fin) + 1);
    await outils.attendre();
    const a = (await etat(p, u)).abonnements[0]!;
    expect(a.status).toBe("echec");
    expect(jours(fin, a.graceUntil!)).toBe(14);
    expect(jours(fin, a.nextRetryAt!)).toBe(3);
    expect(await droitsDe(u)).toMatchObject({ famille: "famille", abonnementFamille: { echec: { jusquAu: a.graceUntil } } });
    outils.avancer(3);
    await outils.attendre();
    const b = (await etat(p, u)).abonnements[0]!;
    expect(jours(fin, b.nextRetryAt!)).toBe(7);
    expect(b.graceUntil).toEqual(a.graceUntil);
    outils.avancer(4);
    await outils.attendre();
    expect(jours(fin, (await etat(p, u)).abonnements[0]!.nextRetryAt!)).toBe(14);
    outils.avancer(7);
    await outils.attendre();
    const e = await etat(p, u);
    expect(e.abonnements[0]).toMatchObject({ status: "arrete" });
    expect(e.factures.map((f) => f.status)).toEqual(["payee", "echec"]);
    expect((await droitsDe(u)).famille).toBe("gratuite");
    expect(await progres()).toEqual(avant);
  });
  it("payer le retard avec une autre carte : une seule fois, même par l'écran et le message à la fois", async () => {
    const u = await personne(p);
    await abonner(u, {}, "echoue_ensuite");
    outils.avancer(32);
    await outils.attendre();
    const s = (await preparerCarte(u, "regler", "/famille/abonnement/regler"))!;
    expect(confirmerEssai(s.secret, "accepte", false)).toBe("fini");
    await Promise.all([finirSessionCarte(s.session), finirSessionCarte(s.session)]);
    await outils.attendre();
    const e = await etat(p, u);
    expect(e.abonnements[0]).toMatchObject({ status: "actif", graceUntil: null, nextRetryAt: null });
    expect(e.factures.map((f) => [f.status, f.totalCents])).toEqual([["payee", 804], ["payee", 804]]);
  });
  it("arrêter pendant un retard : fini tout de suite, et plus rien n'est demandé", async () => {
    const u = await personne(p);
    await abonner(u, {}, "echoue_ensuite");
    outils.avancer(32);
    await outils.attendre();
    await arreter(u, "famille", null);
    outils.avancer(30);
    await outils.attendre();
    const e = await etat(p, u);
    expect(e.abonnements[0]!.status).toBe("arrete");
    expect(e.factures.map((f) => f.status)).toEqual(["payee", "annulee"]);
  });
  it("rappel trente jours avant un renouvellement annuel, jamais pour un abonnement arrêté", async () => {
    const u = await personne(p);
    await abonner(u, { rythme: "an" });
    const id = (await etat(p, u)).abonnements[0]!.id;
    const a = async (n: number) => (await rappelsAEnvoyer(dans(n))).some((x) => x.abonnement === id);
    expect([await a(300), await a(340)]).toEqual([false, true]);
    await arreter(u, "famille", null);
    expect(await a(340)).toBe(false);
  });
});

describe("rembourser", () => {
  const rembourser = (facture: string, cents: number, raison: "autre" | "change_avis" = "autre") => avecEquipe({ userId: m.finance }, (tx) => reserver(tx, { userId: m.finance }, { facture, cents, raison, motif: "Essai" }));
  it("partiel, puis le reste ; jamais plus que payé ; l'accès reste si la personne n'a pas changé d'avis", async () => {
    const u = await personne(p);
    await abonner(u);
    const f = (await etat(p, u)).factures[0]!;
    const un = await rembourser(f.id, 300);
    if (un.etat !== "transmis") throw new Error(un.etat);
    await Promise.all([transmettre(un.id), transmettre(un.id)]);
    expect(await rembourser(f.id, 505)).toEqual({ etat: "trop", reste: 504 });
    expect((await etat(p, u)).factures[0]!.status).toBe("payee");
    const deux = await rembourser(f.id, 504);
    if (deux.etat !== "transmis") throw new Error(deux.etat);
    await transmettre(deux.id);
    await outils.attendre();
    const e = await etat(p, u);
    expect(e.factures[0]!.status).toBe("remboursee");
    expect(e.abonnements[0]!.status).toBe("actif");
    const l = await p.db.select().from(t.refunds).where(eq(t.refunds.invoiceId, f.id));
    expect(l.map((x) => [x.amountCents, x.status]).sort()).toEqual([[300, "rembourse"], [504, "rembourse"]]);
    expect(outils.factures(e.client!.stripeCustomerId!)[0]!.remboursements).toHaveLength(2);
  });
  it("deux clics de l'équipe au même instant : un seul remboursement total", async () => {
    const u = await personne(p);
    await abonner(u);
    const f = (await etat(p, u)).factures[0]!;
    const l = await Promise.all([rembourser(f.id, 804), rembourser(f.id, 804)]);
    expect(l.map((x) => x.etat).sort()).toEqual(["transmis", "trop"]);
  });
  it("« je change d'avis », tout est rendu : l'abonnement s'arrête aussi", async () => {
    const u = await personne(p);
    await abonner(u);
    const f = (await etat(p, u)).factures[0]!;
    await p.db.insert(t.refunds).values({ invoiceId: f.id, amountCents: 804, reason: "change_avis", requestedBy: u });
    const r = await rembourser(f.id, 804);
    if (r.etat !== "transmis") throw new Error(r.etat);
    await transmettre(r.id);
    await outils.attendre();
    expect((await etat(p, u)).abonnements[0]!.status).toBe("arrete");
    expect((await droitsDe(u)).famille).toBe("gratuite");
    expect(await p.db.select().from(t.refunds).where(eq(t.refunds.invoiceId, f.id))).toHaveLength(1);
  });
  it("Stripe en panne : la demande reste, la tâche la transmet, une seule fois", async () => {
    const u = await personne(p);
    await abonner(u);
    const e = await etat(p, u);
    const r = await rembourser(e.factures[0]!.id, 804);
    if (r.etat !== "transmis") throw new Error(r.etat);
    outils.panne(true);
    await expect(transmettre(r.id)).rejects.toThrow();
    outils.panne(false);
    await p.db.update(t.refunds).set({ handledAt: sql`now() - interval '5 minutes'` }).where(eq(t.refunds.id, r.id));
    expect((await rattraper()).remboursements).toBe(1);
    await rattraper();
    expect(outils.factures(e.client!.stripeCustomerId!)[0]!.remboursements).toHaveLength(1);
  });
  it("remboursement fait dans Stripe, et litige : notés ici", async () => {
    const u = await personne(p);
    await abonner(u);
    const e = await etat(p, u);
    const f = outils.factures(e.client!.stripeCustomerId!)[0]!;
    outils.rembourserAilleurs(f.id, 804);
    outils.litige(f.id);
    await outils.attendre();
    expect((await etat(p, u)).factures[0]!.status).toBe("remboursee");
    expect((await messages()).some((x) => x.type === "charge.dispute.created" && x.effect === "Litige à traiter dans Stripe")).toBe(true);
    expect(await p.db.select().from(t.auditLog).where(eq(t.auditLog.action, "litige_recu"))).toHaveLength(1);
  });
});

describe("école et fermeture", () => {
  it("un enseignant Pro rejoint une école sous licence : l'offre s'arrête, le temps restant est rendu, une seule fois", async () => {
    const u = await personne(p, { spaces: ["enseignant"] });
    await abonner(u, { offre: "pro" });
    const f = (await etat(p, u)).factures[0]!;
    await p.db.update(t.subscriptions).set({ currentPeriodStart: dans(-15), currentPeriodEnd: dans(15) }).where(eq(t.subscriptions.id, f.subscriptionId!));
    const r = await arreterPourEcole(u);
    // La moitié de 10,34 $, au cent inférieur ou exact.
    expect(r!.rendu).toBeGreaterThanOrEqual(516);
    expect(r!.rendu).toBeLessThanOrEqual(517);
    expect(await arreterPourEcole(u)).toBeNull();
    await outils.attendre();
    const e = await etat(p, u);
    expect(e.abonnements[0]).toMatchObject({ status: "arrete", cancelReason: "ecole" });
    expect(await p.db.select().from(t.refunds).where(eq(t.refunds.invoiceId, f.id))).toEqual([expect.objectContaining({ amountCents: r!.rendu, status: "rembourse" })]);
  });
  it("une école sous licence ouvre l'offre complète, et l'enseignant n'a rien à acheter", async () => {
    await p.db.insert(t.licences).values({ schoolId: m.ecole, seats: 100, pricePerSeatCents: 500, startsOn: dans(-10).toISOString().slice(0, 10), endsOn: dans(300).toISOString().slice(0, 10), status: "active" });
    expect((await droitsDe(m.anne)).enseignant).toBe("ecole");
    expect(await preparerAbonnement(m.anne, demande({ offre: "pro" }))).toEqual({ etat: "ecole" });
    await p.db.update(t.memberships).set({ status: "retire" }).where(eq(t.memberships.userId, m.bruno));
    expect((await droitsDe(m.bruno)).enseignant).toBe("gratuite");
  });
  it("compte fermé : l'abonnement s'arrête, même si Stripe était en panne ; l'effacement passe ensuite", async () => {
    const u = await personne(p);
    await abonner(u);
    await p.db.update(t.users).set({ status: "ferme", eraseBy: dans(-1) }).where(eq(t.users.id, u));
    expect(await effacerComptes()).toMatchObject({ abonnes: 1 });
    outils.panne(true);
    await expect(arreterPourFermeture(u)).rejects.toThrow();
    outils.panne(false);
    expect((await rattraper()).arrets).toBe(1);
    await outils.attendre();
    const client = (await etat(p, u)).client!;
    expect(await effacerComptes()).toMatchObject({ abonnes: 0, comptes: 1 });
    // Les factures restent, sans nom. Un message tardif ne ramène rien de personnel.
    await synchroniser(client.stripeCustomerId!);
    const [c] = await p.db.select().from(t.billingCustomers).where(eq(t.billingCustomers.id, client.id));
    expect(c).toMatchObject({ userId: null, billingEmail: "", cardLast4: null });
    expect(await p.db.select().from(t.invoices).where(eq(t.invoices.customerId, client.id))).toHaveLength(1);
  });
});

it("la sonde des paiements mesure Stripe pour vrai", async () => {
  const lire = async () => (await p.db.select().from(t.serviceChecks).where(eq(t.serviceChecks.service, "paiements")))[0]!.status;
  await mesurerServices();
  expect(await lire()).toBe("en_service");
  outils.panne(true);
  await mesurerServices();
  expect(await lire()).toBe("en_panne");
});
