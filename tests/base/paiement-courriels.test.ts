// Les courriels de paiement : le bon, à la bonne personne, une seule fois, même si l'événement revient, se perd ou arrive en retard.
import { and, eq, like, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import PageRembOk from "@/app/famille/abonnement/remboursement/envoye/page";
import { envoyerFacture } from "@/server/actions/administration";
import { inviterEquipe, recevoirFacture } from "@/server/actions/ecole";
import * as actions from "@/server/actions/pay";
import { preparerLicence } from "@/server/actions/pay-ecole";
import { refuserRemboursement, rembourser } from "@/server/actions/pay-equipe";
import { creerClasse } from "@/server/actions/prof-a";
import { t, uuidV7 } from "@/server/db";
import { arreter } from "@/server/paiement/abonnement";
import { annoncer } from "@/server/paiement/courriels";
import { confirmerEssai, ecrireMessage, outils, signer } from "@/server/paiement/essai";
import { rattraper } from "@/server/paiement/rattrapage";
import * as recus from "@/server/paiement/recus";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { abonner, brancher, debrancher, etat, personne, recevoir } from "./paiement-aide";
import { adulteConnecte, equipeConnectee, pardonner } from "./sessions";
import { courrielsDe as tousDe, type Visiteur } from "./visiteur";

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
afterEach(() => {
  outils.panne(false);
  vi.restoreAllMocks();
});
afterAll(() => p.fermer());

/** Une personne neuve, à qui l'on écrit à sa propre adresse. */
async function neuve(espace: "famille" | "enseignant" = "famille") {
  const email = `mel.${m.marque}.${++n}@exemple.ca`;
  const id = await personne(p, { email, name: "Nadia Keïta", spaces: [espace] });
  await pardonner(email);
  return { id, email };
}
const enfant = async (parent: string, prenom: string) => {
  const id = uuidV7();
  await p.db.insert(t.students).values({ id, firstName: prenom, lastInitial: "K.", grade: 4, origin: "famille" });
  await p.db.insert(t.guardianships).values({ userId: parent, studentId: id });
};
/** Sans le lien qui a servi à entrer. */
const courrielsDe = (a: string) => tousDe(a).filter((c) => c.sujet !== "Votre lien pour entrer");
const objets = (a: string) => courrielsDe(a).map((c) => c.sujet.replace(/[\u00a0\u202f]/g, " "));
const texteDe = (a: string, i = -1) => courrielsDe(a).at(i)!.texte.replace(/[\u00a0\u202f]/g, " ");
const rejouer = async () => {
  for (const e of outils.evenements()) await recevoir(ecrireMessage(e), signer(ecrireMessage(e)));
};
const donnees = <D,>(r: { reponse: { etat: string; donnees?: D } | null }) => (r.reponse?.etat === "ok" ? r.reponse.donnees : r.reponse);

describe("reçu, échec, arrêt, renouvellement", () => {
  it("un paiement : un reçu au cent près, en HTML et en texte ; l'événement revient dix fois, un seul courriel", async () => {
    const u = await neuve();
    await abonner(u.id, { courriel: u.email });
    await Promise.all([rejouer(), rejouer(), annoncer({ personne: u.id }), annoncer("tous")]);
    await rattraper();
    expect(objets(u.email)).toEqual(["Reçu de 8,04 $"]);
    const [c] = courrielsDe(u.email);
    const f = (await etat(p, u.id)).factures[0]!;
    for (const x of ["6,99 $", "TPS (5 %) : 0,35 $", "TVQ (9,975 %) : 0,70 $", "Total : 8,04 $", `/recus/${f.number}`]) expect(texteDe(u.email)).toContain(x);
    expect(c!.html).toContain("Merci, votre abonnement est actif");
    expect(c!.html).not.toMatch(/<img|<script|https?:\/\/(?!localhost)/);
    expect(await p.db.select({ s: t.emailLog.status }).from(t.emailLog).where(eq(t.emailLog.dedupeKey, `recu:${f.id}`))).toEqual([{ s: "envoye" }]);
  });
  it("message perdu : le reçu part quand même, au rattrapage", async () => {
    debrancher();
    const u = await neuve();
    await abonner(u.id, { courriel: u.email });
    expect(objets(u.email)).toEqual([]);
    await rattraper();
    await rattraper();
    expect(objets(u.email)).toEqual(["Reçu de 8,04 $"]);
  });
  it("paiement refusé : les vraies dates, l'enfant nommé seulement à l'adresse du compte", async () => {
    const [u, bureau] = [await neuve(), `bureau.${m.marque}@exemple.ca`];
    await enfant(u.id, "Naomi");
    await abonner(u.id, { courriel: u.email }, "echoue_ensuite");
    outils.avancer(32);
    await outils.attendre();
    await rejouer();
    expect(objets(u.email)).toEqual(["Reçu de 8,04 $", "Votre paiement n'est pas passé"]);
    expect(texteDe(u.email)).toMatch(/Bonjour Nadia, le paiement de 8,04 \$ du .+ a été refusé par votre banque\. L'accès de Naomi continue jusqu'au .+\./);
    expect(texteDe(u.email)).toMatch(/Nous réessayons le .+, le .+ et le .+\./);
    const v = await neuve();
    await enfant(v.id, "Naomi");
    await abonner(v.id, { courriel: bureau }, "echoue_ensuite");
    outils.avancer(32);
    await outils.attendre();
    expect(courrielsDe(bureau)).toHaveLength(2);
    expect(JSON.stringify(courrielsDe(bureau))).not.toContain("Naomi");
    expect(texteDe(bureau)).toContain("Votre accès continue");
    // Aucun objet ne nomme un enfant.
    expect([...courrielsDe(u.email), ...courrielsDe(bureau)].filter((c) => c.sujet.includes("Naomi"))).toEqual([]);
    // Jamais réglé : la fin est annoncée une fois.
    outils.avancer(15);
    await outils.attendre();
    await rejouer();
    expect(objets(u.email).filter((x) => x === "Votre abonnement est arrêté")).toHaveLength(1);
  });
  it("arrêt : une confirmation avec la date ; la vraie fin, un mois plus tard, n'écrit rien de plus", async () => {
    const u = await neuve();
    await abonner(u.id, { courriel: u.email });
    const v = await adulteConnecte(u.email, "famille");
    await v.action(actions.arreterAbonnement, { offre: "famille", raison: "" });
    await outils.attendre();
    await rejouer();
    expect(objets(u.email)).toEqual(["Reçu de 8,04 $", "Votre abonnement est arrêté"]);
    expect(texteDe(u.email)).toMatch(/Bonjour Nadia, aucun autre paiement ne sera pris\. Vous gardez tout jusqu'au .+ 20\d\d, puis votre compte devient gratuit avec vos progrès\./);
    outils.avancer(32);
    await outils.attendre();
    await rattraper();
    expect(courrielsDe(u.email)).toHaveLength(2);
  });
  it("rappel annuel : trente jours avant, une fois par année ; jamais après un arrêt", async () => {
    const [u, w] = [await neuve(), await neuve()];
    for (const x of [u, w]) {
      await abonner(x.id, { courriel: x.email, rythme: "an" });
      if (x === w) await arreter(x.id, "famille", null);
      const a = (await etat(p, x.id)).abonnements[0]!;
      await p.db.update(t.subscriptions).set({ currentPeriodEnd: dans(29) }).where(eq(t.subscriptions.id, a.id));
    }
    await Promise.all([annoncer("tous"), annoncer("tous")]);
    await annoncer("tous");
    const rappels = (a: string) => courrielsDe(a).filter((c) => c.sujet.startsWith("Votre abonnement se renouvelle le"));
    expect(rappels(u.email)).toHaveLength(1);
    expect(rappels(w.email)).toHaveLength(0);
    expect(rappels(u.email)[0]!.texte.replace(/[\u00a0\u202f]/g, " ")).toMatch(/80,37 \$ seront pris le .+ sur la carte qui finit par 4242, taxes comprises/);
  });
  it("en ligne sans vendeur complet, aucun courriel de paiement ne sort", async () => {
    debrancher();
    const u = await neuve();
    await abonner(u.id, { courriel: u.email });
    vi.spyOn(recus, "recuPermis").mockReturnValue(false);
    await rattraper();
    expect(courrielsDe(u.email)).toEqual([]);
  });
});

describe("remboursement", () => {
  const demander = async () => {
    const u = await neuve();
    await enfant(u.id, "Naomi");
    await abonner(u.id, { courriel: u.email });
    const v = await adulteConnecte(u.email, "famille");
    const facture = (await etat(p, u.id)).factures[0]!.id;
    await v.action(actions.demanderRemboursement, { facture, raison: "change_avis", detail: "Trop cher pour nous" });
    return { ...u, v, facture };
  };
  const refus = (paiement: string) => ({ paiement, reponse: "Le délai de trente jours est passé.", motif: "Hors délai" });
  const lignes = (facture: string) => p.db.select().from(t.refunds).where(eq(t.refunds.invoiceId, facture));

  it("accepté : montant, carte et effet sur le compte, une fois", async () => {
    const u = await demander();
    await finance.action(rembourser, { paiement: u.facture, part: "tout", vu: 804, raison: "change_avis", motif: "Demande" });
    await outils.attendre();
    await rejouer();
    await rattraper();
    expect(objets(u.email)).toEqual(["Reçu de 8,04 $", "8,04 $ remboursés"]);
    expect(texteDe(u.email)).toContain("Bonjour Nadia, 8,04 $ reviennent sur la carte qui finit par 4242, dans un délai visé de 10 jours ouvrables. Le compte de Naomi est maintenant gratuit.");
  });
  it("refusé : rôle, réponse et motif obligatoires, journal, courriel et page ; rien n'est rendu, l'accès reste", async () => {
    const u = await demander();
    const support = (await equipeConnectee(m.courriel("support"))).v;
    expect((await support.action(refuserRemboursement, refus(u.facture))).reponse?.etat).not.toBe("ok");
    expect((await u.v.action(refuserRemboursement, refus(u.facture))).reponse?.etat).not.toBe("ok");
    expect((await finance.action(refuserRemboursement, { ...refus(u.facture), reponse: "non" })).reponse?.etat).toBe("invalide");
    expect((await finance.action(refuserRemboursement, { ...refus(u.facture), motif: "" })).reponse?.etat).toBe("invalide");
    expect((await lignes(u.facture)).map((x) => x.status)).toEqual(["demande"]);
    const deux = await Promise.all([finance.action(refuserRemboursement, refus(u.facture)), finance.action(refuserRemboursement, refus(u.facture))]);
    expect(deux.map((r) => (donnees(r) as { etat: string }).etat).sort()).toEqual(["absente", "refusee"]);
    await rattraper();
    expect(await lignes(u.facture)).toEqual([expect.objectContaining({ status: "refuse", stripeRefundId: null, details: expect.stringContaining("Trop cher pour nous") })]);
    expect(objets(u.email)).toEqual(["Reçu de 8,04 $", "Votre demande de remboursement"]);
    expect(texteDe(u.email)).toContain("Pourquoi : Le délai de trente jours est passé.");
    expect(texteDe(u.email)).not.toContain("Hors délai");
    const e = await etat(p, u.id);
    expect([e.factures[0]!.status, e.abonnements[0]!.status]).toEqual(["payee", "actif"]);
    expect(outils.factures(e.client!.stripeCustomerId!)[0]!.remboursements).toEqual([]);
    const j = await p.db.select().from(t.auditLog).where(and(eq(t.auditLog.action, "remboursement_refuse"), eq(t.auditLog.targetId, u.facture)));
    expect(j).toEqual([expect.objectContaining({ reason: "Hors délai" })]);
    const page = await u.v.page(PageRembOk);
    expect(page.vers).toBeNull();
  });
  it("accepter et refuser au même instant : une seule réponse, et une seule est annoncée", async () => {
    for (let i = 0; i < 4; i++) {
      const u = await demander();
      await Promise.all([finance.action(rembourser, { paiement: u.facture, part: "tout", vu: 804, raison: "change_avis", motif: "Demande" }), finance.action(refuserRemboursement, refus(u.facture))]);
      await outils.attendre();
      await rattraper();
      const l = await lignes(u.facture);
      const rendu = l.filter((x) => x.status === "rembourse").length;
      expect(objets(u.email).filter((x) => x === "8,04 $ remboursés")).toHaveLength(rendu);
      expect(objets(u.email).filter((x) => x === "Votre demande de remboursement")).toHaveLength(l.filter((x) => x.status === "refuse").length);
    }
  });
});

describe("école et enseignant", () => {
  const PIEGE = `Collège <img src=x onerror=alert(1)>\u2028Bcc: x@exemple.ca "&"`;
  async function ecole() {
    const id = uuidV7();
    const compta = `compta.mel.${m.marque}.${++n}@exemple.ca`;
    await p.db.insert(t.schools).values({ id, name: PIEGE, province: "QC", status: "active", billingAddress: "1, rue Neuve", billingEmail: compta });
    const direction = await neuve();
    await p.db.insert(t.memberships).values({ userId: direction.id, schoolId: id, role: "direction" });
    return { id, compta, direction, v: await adulteConnecte(direction.email, "ecole") };
  }
  it("facture, puis facture acquittée : une fois chacune, et le nom de l'école n'est jamais du HTML", async () => {
    const e = await ecole();
    await e.v.action(recevoirFacture, { eleves: "340", moyen: "facture" });
    await annoncer({ ecole: e.id });
    expect(courrielsDe(e.compta)).toHaveLength(1);
    const [c] = courrielsDe(e.compta);
    expect(c!.sujet).toMatch(/^Facture ARC-E-\d+, Collège <img/);
    expect(c!.sujet).not.toMatch(/[\u2028\n\r]/);
    expect(c!.html).not.toContain("<img");
    expect(texteDe(e.compta)).toMatch(/voici la facture de la licence 20\d\d pour 340 élèves\. Elle est à payer avant le .+, par carte ou par virement\./);
    expect(texteDe(e.compta)).toMatch(/Votre facture de 1.954,58 \$/);
    const s = donnees(await e.v.action(preparerLicence)) as { secret: string };
    confirmerEssai(s.secret, "accepte", true);
    await outils.attendre();
    await rejouer();
    await rattraper();
    expect(courrielsDe(e.compta).map((x) => x.sujet.split(" ").slice(0, 2).join(" "))).toEqual([expect.stringMatching(/^Facture ARC-E/), "Facture acquittée"]);
    expect(texteDe(e.compta)).toMatch(/Total : 1.954,58 \$/);
  });
  it("l'équipe renvoie la facture ; l'invitation nomme la personne qui invite, et échappe l'école", async () => {
    const e = await ecole();
    await e.v.action(recevoirFacture, { eleves: "10", moyen: "facture" });
    expect(donnees(await finance.action(envoyerFacture, { ecole: e.id }))).toMatchObject({ etat: "envoyee" });
    expect(courrielsDe(e.compta)).toHaveLength(2);
    const collegue = `collegue.${m.marque}@exemple.ca`;
    await e.v.action(inviterEquipe, { courriels: collegue, role: "enseignant" });
    const [c] = courrielsDe(collegue);
    expect(c!.sujet).toBe("Nadia Keïta vous invite");
    expect(c!.texte).toContain("la licence du Collège");
    expect(c!.texte).toContain("#jeton=");
    expect(c!.html).not.toContain("<img");
  });
  it("première classe : une bienvenue ; la deuxième demande n'en envoie pas d'autre", async () => {
    const u = await neuve("enseignant");
    const v = await adulteConnecte(u.email, "enseignant");
    const classe = { nom: "4e A", annee: "4", francais: "oui", mathematique: "oui", sciences: "non", univers_social: "non", programme: "QC" };
    await v.action(creerClasse, classe);
    await v.action(creerClasse, classe);
    expect(objets(u.email)).toEqual(["Votre classe est prête"]);
    expect(courrielsDe(u.email)[0]!.texte).toMatch(/\/enseignant\/classes\/[0-9a-f-]{36}\/eleves/);
  });
});

it("la file ne garde ni adresse ni texte", async () => {
  const l = await p.db.select().from(t.emailLog).where(like(t.emailLog.dedupeKey, "recu:%")).orderBy(sql`random()`).limit(5);
  expect(l.length).toBeGreaterThan(0);
  expect(JSON.stringify(l)).not.toContain("@");
});
