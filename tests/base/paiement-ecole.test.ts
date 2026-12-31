// La licence d'une école, de la facture au remboursement : vraies sessions, vraie base, messages signés du double local.
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recevoirFacture } from "@/server/actions/ecole";
import { confirmerEssai as confirmerParAction } from "@/server/actions/pay";
import { preparerLicence, suivreLicence } from "@/server/actions/pay-ecole";
import { noterVirement, rembourser } from "@/server/actions/pay-equipe";
import PageCarte from "@/app/ecole/licence/paiement/page";
import PageMerci from "@/app/ecole/licence/merci/page";
import { avecAdulte, avecSysteme, t, uuidV7 } from "@/server/db";
import { lireLicence } from "@/server/ecole/licences";
import { droits } from "@/server/paiement/droits";
import { confirmerEssai, ecrireMessage, outils, signer } from "@/server/paiement/essai";
import { rattraper } from "@/server/paiement/rattrapage";
import { transmettre } from "@/server/paiement/remboursements";
import type { Province } from "@/ecrans/site/licence";
import { creerMonde, proprietaire, type Monde, type Proprietaire } from "./monde";
import { brancher, debrancher, personne, recevoir } from "./paiement-aide";
import { adulteConnecte, equipeConnectee, pardonner } from "./sessions";
import type { Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let finance: Visiteur;
let n = 0;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  finance = (await equipeConnectee(m.courriel("finance"))).v;
});
beforeEach(async () => {
  outils.vider();
  brancher();
  await p.db.delete(t.rateLimits);
});
afterEach(() => outils.panne(false));
afterAll(() => p.fermer());

interface Ecole {
  id: string;
  direction: string;
  prof: string;
  v: Visiteur;
}
/** Une école neuve, avec sa direction connectée et un enseignant. */
async function ecole(province: Province = "QC"): Promise<Ecole> {
  const id = uuidV7();
  await p.db.insert(t.schools).values({ id, name: `École <b>"; drop table x; --</b> ${++n}`, province, status: "active", billingAddress: "1, rue Neuve", billingEmail: `compta.${n}@exemple.ca` });
  const email = `direction.${m.marque}.${n}@exemple.ca`;
  const direction = await personne(p, { email });
  const prof = await personne(p, { spaces: ["enseignant"] });
  await p.db.insert(t.memberships).values([{ userId: direction, schoolId: id, role: "direction" }, { userId: prof, schoolId: id, role: "enseignant" }]);
  await pardonner(email);
  return { id, direction, prof, v: await adulteConnecte(email, "ecole") };
}
const donnees = <D,>(r: { reponse: { etat: string; donnees?: D } | null }) => (r.reponse?.etat === "ok" ? r.reponse.donnees : r.reponse) as D & { etat: string };
const demander = (e: Ecole, eleves = 340, moyen = "facture") => e.v.action(recevoirFacture, { eleves: String(eleves), moyen });
async function etat(e: Ecole) {
  const licences = await p.db.select().from(t.licences).where(eq(t.licences.schoolId, e.id)).orderBy(t.licences.createdAt);
  const factures = (await p.db.select({ f: t.invoices }).from(t.invoices).innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.invoices.customerId)).where(eq(t.billingCustomers.schoolId, e.id)).orderBy(t.invoices.number)).map((x) => x.f);
  const [client] = await p.db.select().from(t.billingCustomers).where(eq(t.billingCustomers.schoolId, e.id));
  return { licences, factures, stripe: client?.stripeCustomerId ?? "" };
}
const acces = async (e: Ecole) => (await avecSysteme("droits d'essai", (tx) => droits(tx, { userId: e.prof }, new Date()))).enseignant;
const preparer = async (e: Ecole) => donnees(await e.v.action(preparerLicence)) as { etat: string; secret: string; session: string };
const payer = async (e: Ecole) => {
  const s = await preparer(e);
  expect(s.etat).toBe("prete");
  expect(confirmerEssai(s.secret, "accepte", true)).toBe("fini");
  await outils.attendre();
  return s;
};
const virement = (facture: string, v = finance) => v.action(noterVirement, { paiement: facture, reference: "VIR-2026-12" });
const journal = (action: string, cible: string) => p.db.select().from(t.auditLog).where(and(eq(t.auditLog.action, action), eq(t.auditLog.targetId, cible)));

describe("payer par carte", () => {
  it("340 élèves au Québec : 1 954,58 $ exactement, et la licence s'ouvre avec le message signé", async () => {
    const e = await ecole();
    expect((await demander(e, 340, "carte")).vers).toBe("/ecole/licence/paiement");
    const avant = await etat(e);
    expect(avant.factures).toMatchObject([{ status: "ouverte", subtotalCents: 170_000, gstCents: 8_500, qstCents: 16_958, totalCents: 195_458 }]);
    expect(avant.licences).toMatchObject([{ status: "a_payer", seats: 340 }]);
    // Une facture à trente jours n'ouvre rien.
    expect(await acces(e)).not.toBe("ecole");
    const s = await payer(e);
    const apres = await etat(e);
    expect(outils.paiements(apres.stripe)).toMatchObject([{ cents: 195_458, facture: avant.factures[0]!.id }]);
    expect(apres.factures).toMatchObject([{ status: "payee", method: "carte", cardLast4: "4242", totalCents: 195_458 }]);
    expect(apres.licences).toMatchObject([{ status: "active" }]);
    expect(await acces(e)).toBe("ecole");
    const page = await e.v.page(PageMerci, {}, { session: s.session });
    expect(page.vers).toBeNull();
    expect((await e.v.page(PageCarte)).vers).toBe("/ecole/licence");
  });
  it.each([["ON", 10, 5_650], ["NB", 10, 5_750], ["AB", 10, 5_250], ["QC", 1, 575]] as const)("%s, %i élèves : %i cents, facture et Stripe d'accord", async (province, eleves, cents) => {
    const e = await ecole(province);
    await demander(e, eleves, "carte");
    await payer(e);
    const x = await etat(e);
    expect(x.factures).toMatchObject([{ status: "payee", totalCents: cents }]);
    expect(outils.paiements(x.stripe)).toMatchObject([{ cents }]);
  });
  it("aucun montant, aucune facture et aucune école du navigateur ne comptent", async () => {
    const [a, b] = [await ecole(), await ecole()];
    await demander(a, 340);
    await demander(b, 10);
    const fa = (await etat(a)).factures[0]!;
    const s = donnees(await b.v.action(preparerLicence, { ecole: a.id, facture: fa.id, total: 1, eleves: 1 })) as { secret: string };
    confirmerEssai(s.secret, "accepte", true);
    await outils.attendre();
    expect((await etat(a)).factures[0]!.status).toBe("ouverte");
    expect((await etat(b)).factures).toMatchObject([{ status: "payee", totalCents: 5_749 }]);
  });
  it("carte refusée ou vérification annulée : rien n'est pris, rien ne s'ouvre, et la même page repart", async () => {
    const e = await ecole();
    await demander(e, 20);
    const s = await preparer(e);
    expect(donnees(await e.v.action(confirmerParAction, { secret: s.secret, carte: "refuse", approuve: "non" })).etat).toBe("refus");
    expect(donnees(await e.v.action(confirmerParAction, { secret: s.secret, carte: "verifie", approuve: "non" })).etat).toBe("verification");
    expect((await etat(e)).licences).toMatchObject([{ status: "a_payer" }]);
    expect(donnees(await e.v.action(suivreLicence, { session: s.session }))).toEqual({ etat: "carte" });
    expect(donnees(await e.v.action(confirmerParAction, { secret: s.secret, carte: "verifie", approuve: "oui" })).etat).toBe("fini");
    await outils.attendre();
    expect((await etat(e)).licences).toMatchObject([{ status: "active" }]);
  });
  it("une autre école, un enseignant de l'école et une personne sans école ne touchent pas la session", async () => {
    const [e, autre] = [await ecole(), await ecole()];
    await demander(e, 20);
    await demander(autre, 20);
    await preparer(autre);
    const s = await preparer(e);
    expect(donnees(await autre.v.action(suivreLicence, { session: s.session }))).toEqual({ etat: "inconnue" });
    expect(donnees(await autre.v.action(confirmerParAction, { secret: s.secret, carte: "accepte", approuve: "oui" })).etat).toBe("expiree");
    const courriel = `prof.${m.marque}.${++n}@exemple.ca`;
    const prof = await personne(p, { email: courriel, spaces: ["enseignant"] });
    await p.db.insert(t.memberships).values({ userId: prof, schoolId: e.id, role: "enseignant" });
    await pardonner(courriel);
    const v = await adulteConnecte(courriel, "enseignant");
    expect(donnees(await v.action(confirmerParAction, { secret: s.secret, carte: "accepte", approuve: "oui" })).etat).toBe("expiree");
    expect((await v.action(preparerLicence)).reponse).toMatchObject({ etat: "refuse" });
    await payer(e);
    expect((await autre.v.page(PageMerci, {}, { session: s.session })).vers).toBe("/ecole/licence");
    expect((await etat(autre)).licences).toMatchObject([{ status: "a_payer" }]);
  });
});

describe("messages en double, en retard, perdus", () => {
  it("le même message dix fois : une seule licence, un seul paiement", async () => {
    const e = await ecole();
    await demander(e);
    await payer(e);
    const texte = ecrireMessage(outils.evenements().at(-1)!);
    await Promise.all(Array.from({ length: 10 }, () => recevoir(texte, signer(texte))));
    const x = await etat(e);
    expect(x.factures.map((f) => f.status)).toEqual(["payee"]);
    expect(x.licences.map((l) => l.status)).toEqual(["active"]);
    expect(outils.paiements(x.stripe)[0]!.remboursements).toEqual([]);
  });
  it("message perdu : l'écran d'attente relit Stripe ; sinon la tâche de dix minutes le rattrape", async () => {
    debrancher();
    const [a, b] = [await ecole(), await ecole()];
    for (const e of [a, b]) await demander(e, 30);
    const s = await payer(a);
    await payer(b);
    expect((await etat(a)).licences[0]!.status).toBe("a_payer");
    expect(donnees(await a.v.action(suivreLicence, { session: s.session })).etat).toBe("ok");
    expect((await etat(a)).licences[0]!.status).toBe("active");
    expect((await etat(b)).licences[0]!.status).toBe("a_payer");
    await rattraper();
    expect((await etat(b)).licences[0]!.status).toBe("active");
  });
  it("message perdu, puis nouvelle demande : la licence payée compte, aucune seconde facture", async () => {
    debrancher();
    const e = await ecole();
    await p.db.insert(t.licences).values({ schoolId: e.id, seats: 30, pricePerSeatCents: 500, startsOn: "2026-01-16", endsOn: "2027-01-15", status: "active" });
    await demander(e, 30);
    await payer(e);
    expect(donnees(await demander(e, 40)).etat).toBe("deja_payee");
    const x = await etat(e);
    expect(x.factures.map((f) => f.status)).toEqual(["payee"]);
    expect(x.licences.map((l) => [l.status, l.startsOn, l.endsOn])).toEqual([["active", "2026-01-16", "2027-01-15"], ["active", "2027-01-16", "2028-01-15"]]);
  });
  it("Stripe en panne : la facture se demande quand même, la carte attend", async () => {
    const e = await ecole();
    await demander(e, 30);
    await preparer(e);
    outils.panne(true);
    expect((await demander(e, 31)).vers).toMatch(/^\/factures\/ARC-E-/);
    expect((await e.v.action(preparerLicence)).reponse!.etat).toBe("erreur");
    expect((await etat(e)).licences.filter((l) => l.status === "active")).toEqual([]);
  });
});

describe("une facture ne se paie qu'une fois", () => {
  it("deux personnes de la direction en même temps : une seule session, un seul débit", async () => {
    const e = await ecole();
    await demander(e);
    const l = await Promise.all([preparer(e), preparer({ ...e, v: e.v.copie() }), preparer({ ...e, v: e.v.copie() })]);
    expect(new Set(l.map((x) => x.session)).size).toBe(1);
    expect(l.map((x) => confirmerEssai(x.secret, "accepte", true))).toEqual(["fini", "expiree", "expiree"]);
    await outils.attendre();
    const x = await etat(e);
    expect(outils.paiements(x.stripe)).toHaveLength(1);
    expect(x.licences.map((y) => y.status)).toEqual(["active"]);
  });
  it("payée par carte : le virement est refusé, même quand le message de Stripe s'est perdu", async () => {
    debrancher();
    const e = await ecole();
    await demander(e);
    await payer(e);
    const f = (await etat(e)).factures[0]!;
    expect(donnees(await virement(f.id))).toEqual({ etat: "deja" });
    expect((await etat(e)).factures).toMatchObject([{ status: "payee", method: "carte" }]);
    expect(await journal("virement_recu", f.id)).toEqual([]);
  });
  it("payée par virement : la page de carte déjà ouverte se ferme, et un paiement déjà parti est rendu une seule fois", async () => {
    const e = await ecole();
    await demander(e);
    const s = await preparer(e);
    const f = (await etat(e)).factures[0]!;
    expect(donnees(await virement(f.id))).toMatchObject({ etat: "recu", cents: 195_458 });
    expect(confirmerEssai(s.secret, "accepte", true)).toBe("expiree");
    expect((await preparer(e)).etat).toBe("absent");
    const { stripe } = await etat(e);
    outils.payerQuandMeme(stripe, f.id, 195_458);
    await outils.attendre();
    await Promise.all([rattraper(), rattraper()]);
    const x = await etat(e);
    expect(x.factures).toMatchObject([{ status: "payee", method: "virement" }]);
    expect(x.licences).toMatchObject([{ status: "active" }]);
    expect(outils.paiements(stripe).map((y) => y.remboursements.map((r) => r.cents))).toEqual([[195_458]]);
    expect(await journal("paiement_en_trop_rendu", f.id)).toMatchObject([{ actorKind: "systeme", after: { rendu_cents: 195_458 } }]);
    expect(await journal("virement_recu", f.id)).toMatchObject([{ actorKind: "equipe", actorId: m.finance, reason: "VIR-2026-12" }]);
  });
  it("carte et virement au même instant, six fois : une licence, et jamais d'argent gardé en double", async () => {
    for (let i = 0; i < 6; i++) {
      const e = await ecole();
      await demander(e, 50);
      const s = await preparer(e);
      const f = (await etat(e)).factures[0]!;
      const carte = async () => {
        const r = confirmerEssai(s.secret, "accepte", true);
        await outils.attendre();
        return r;
      };
      const [c, w] = i % 2 ? await Promise.all([carte(), virement(f.id)]) : (await Promise.all([virement(f.id), carte()])).reverse() as [string, Awaited<ReturnType<typeof virement>>];
      await outils.attendre();
      await rattraper();
      const x = await etat(e);
      expect(x.licences.map((l) => l.status)).toEqual(["active"]);
      expect(x.factures.map((y) => y.status)).toEqual(["payee"]);
      const garde = outils.paiements(x.stripe).reduce((k, y) => k + y.cents - y.remboursements.reduce((a, r) => a + r.cents, 0), 0);
      expect(garde + (donnees(w).etat === "recu" ? f.totalCents : 0), `${c} ${donnees(w).etat}`).toBe(f.totalCents);
    }
  });
  it("deux virements notés en même temps : un seul compte", async () => {
    const e = await ecole();
    await demander(e);
    const f = (await etat(e)).factures[0]!;
    const l = await Promise.all([virement(f.id), virement(f.id, finance.copie()), virement(f.id, finance.copie())]);
    expect(l.map((x) => donnees(x).etat).sort()).toEqual(["deja", "deja", "recu"]);
    expect(await journal("virement_recu", f.id)).toHaveLength(1);
  });
  it("facture remplacée : son paiement en route est rendu, et n'ouvre pas l'ancienne licence", async () => {
    const e = await ecole();
    await demander(e, 340);
    const s = await preparer(e);
    const ancienne = (await etat(e)).factures[0]!;
    await demander(e, 300);
    expect(confirmerEssai(s.secret, "accepte", true)).toBe("expiree");
    const { stripe } = await etat(e);
    outils.payerQuandMeme(stripe, ancienne.id, ancienne.totalCents);
    await outils.attendre();
    const x = await etat(e);
    expect(x.factures.map((f) => f.status)).toEqual(["annulee", "ouverte"]);
    expect(x.licences.map((l) => l.status)).toEqual(["annulee", "a_payer"]);
    expect(outils.paiements(stripe)[0]!.remboursements).toMatchObject([{ cents: ancienne.totalCents }]);
    expect(donnees(await virement(ancienne.id))).toEqual({ etat: "annulee" });
  });
  it("un montant qui n'est pas celui de la facture n'ouvre rien et revient", async () => {
    const e = await ecole();
    await demander(e);
    await preparer(e);
    const x = await etat(e);
    outils.payerQuandMeme(x.stripe, x.factures[0]!.id, 100);
    await outils.attendre();
    expect((await etat(e)).licences[0]!.status).toBe("a_payer");
    expect(outils.paiements(x.stripe)[0]!.remboursements).toMatchObject([{ cents: 100 }]);
  });
});

describe("échéance, renouvellement, remboursement", () => {
  it("la même demande un autre jour rend la même facture ; après l'échéance elle est en retard, toujours payable, et rien n'est ouvert", async () => {
    const e = await ecole();
    const a = (await demander(e, 60)).vers;
    const f = (await etat(e)).factures[0]!;
    await p.db.update(t.invoices).set({ issuedAt: new Date(Date.now() - 40 * 86_400_000), dueAt: new Date(Date.now() - 10 * 86_400_000) }).where(eq(t.invoices.id, f.id));
    await p.db.update(t.licences).set({ startsOn: "2026-11-20", endsOn: "2027-11-19" }).where(eq(t.licences.id, f.licenceId!));
    expect((await demander(e, 60)).vers).toBe(a);
    const vue = await e.v.lire(() => avecAdulte({ userId: e.direction, espace: "ecole" }, (tx) => lireLicence(tx, { userId: e.direction, nom: "D", espace: "ecole" } as Parameters<typeof lireLicence>[1])));
    expect(vue.factures.map((x) => x.statut)).toEqual(["retard"]);
    expect(await acces(e)).not.toBe("ecole");
    await payer(e);
    expect((await etat(e)).factures).toMatchObject([{ status: "payee" }]);
  });
  it("un remboursement partiel garde la licence ; tout rendre l'arrête", async () => {
    const e = await ecole();
    await demander(e, 100);
    await payer(e);
    const f = (await etat(e)).factures[0]!;
    const rendre = async (corps: object) => {
      expect((await finance.action(rembourser, { paiement: f.id, raison: "change_avis", motif: "Moins d'élèves", ...corps })).vers).toBe(`/admin/paiements/${f.id}/rembourse`);
      for (const x of await p.db.select().from(t.refunds).where(eq(t.refunds.invoiceId, f.id))) await transmettre(x.id);
      await outils.attendre();
    };
    await rendre({ part: "partie", montant: "10,00", vu: f.totalCents });
    expect(await etat(e)).toMatchObject({ factures: [{ status: "payee" }], licences: [{ status: "active" }] });
    await rendre({ part: "tout", vu: f.totalCents - 1000 });
    expect(await etat(e)).toMatchObject({ factures: [{ status: "remboursee" }], licences: [{ status: "annulee" }] });
    expect(await acces(e)).not.toBe("ecole");
    const l = await p.db.select().from(t.refunds).where(eq(t.refunds.invoiceId, f.id));
    expect(l.map((x) => [x.status, x.amountCents])).toEqual([["rembourse", 1000], ["rembourse", f.totalCents - 1000]]);
  });
  it("seuls l'administration et la finance notent un virement, avec une référence", async () => {
    const e = await ecole();
    await demander(e, 5);
    const f = (await etat(e)).factures[0]!;
    expect((await e.v.action(noterVirement, { paiement: f.id, reference: "moi-même" })).reponse).toMatchObject({ etat: "refuse" });
    const support = (await equipeConnectee(m.courriel("support"))).v;
    expect((await virement(f.id, support)).reponse).toMatchObject({ etat: "refuse" });
    expect((await finance.action(noterVirement, { paiement: f.id, reference: " " })).reponse).toMatchObject({ etat: "invalide" });
    expect((await etat(e)).licences[0]!.status).toBe("a_payer");
  });
  it("rien de personnel chez Stripe ni dans les messages : ni nom d'école, ni courriel", async () => {
    const e = await ecole();
    await demander(e, 5);
    await payer(e);
    expect(JSON.stringify([outils.evenements(), outils.paiements((await etat(e)).stripe)])).not.toMatch(/École|exemple\.ca|drop table/);
  });
});
