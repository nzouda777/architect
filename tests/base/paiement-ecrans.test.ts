// Les gestes et les lectures des écrans de paiement, joués par de vraies sessions sur le double local.
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as actions from "@/server/actions/pay";
import { rembourser } from "@/server/actions/pay-equipe";
import PageMerci from "@/app/famille/abonnement/merci/page";
import { GET as pdf } from "@/app/recus/[numero]/pdf/route";
import { avecAdulte, avecSysteme, t, type Tx } from "@/server/db";
import { droits } from "@/server/paiement/droits";
import { confirmerEssai, outils } from "@/server/paiement/essai";
import { lireAbonnement, lireRemboursables, lireRetard } from "@/server/paiement/lectures";
import { lireRecu, recuPermis, vendeur } from "@/server/paiement/recus";
import { creerMonde, proprietaire, type Monde, type Proprietaire } from "./monde";
import { abonner, brancher, etat, personne } from "./paiement-aide";
import { adulteConnecte, equipeConnectee, pardonner } from "./sessions";
import type { Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let n = 0;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
});
beforeEach(() => {
  outils.vider();
  brancher();
});
afterEach(() => outils.panne(false));
afterAll(() => p.fermer());

/** Une personne neuve et sa session. */
async function neuve(espace: "famille" | "enseignant" = "famille"): Promise<{ id: string; v: Visiteur }> {
  const email = `ecran.${m.marque}.${++n}@exemple.ca`;
  const id = await personne(p, { email, spaces: [espace] });
  await pardonner(email);
  return { id, v: await adulteConnecte(email, espace) };
}
const formulaire = (plus: object = {}) => ({ offre: "famille", rythme: "mois", courriel: "recu@exemple.ca", province: "QC", codePostal: "h2x1y4", ...plus });
const donnees = <D,>(r: { reponse: { etat: string; donnees?: D } | null }) => (r.reponse?.etat === "ok" ? r.reponse.donnees : r.reponse);
const lire = <T,>(userId: string, faire: (tx: Tx) => Promise<T>) => avecAdulte({ userId, espace: "famille" }, faire);
const acces = (id: string) => avecSysteme("droits d'essai", (tx) => droits(tx, { userId: id }, outils.maintenant()));

describe("payer", () => {
  it("un prix, un total ou un état envoyés par le navigateur ne changent rien", async () => {
    const { id, v } = await neuve();
    const r = donnees(await v.action(actions.preparer, formulaire({ prix: 1, total: 1, etat: "payee" })));
    expect(r).toMatchObject({ etat: "prete", devis: { total: 804 } });
    expect((await acces(id)).famille).toBe("gratuite");
  });
  it("province et code postal qui ne vont pas ensemble, courriel faux, offre inconnue : refusés", async () => {
    const { v } = await neuve();
    for (const plus of [{ province: "ON" }, { codePostal: "123" }, { courriel: "faux" }, { offre: "ecole" }, { rythme: "jour" }]) expect((await v.action(actions.preparer, formulaire(plus))).reponse?.etat, JSON.stringify(plus)).toBe("invalide");
  });
  it("l'offre Pro ne s'achète pas depuis un compte famille, ni l'inverse", async () => {
    expect(donnees(await (await neuve()).v.action(actions.preparer, formulaire({ offre: "pro" })))).toEqual({ etat: "espace" });
    expect(donnees(await (await neuve("enseignant")).v.action(actions.preparer, formulaire()))).toEqual({ etat: "espace" });
  });
  it("la page « merci » ouverte à la main ne donne aucun droit", async () => {
    const { id, v } = await neuve();
    for (const recherche of [{}, { session: "cs_essai_invente" }, { session: "../../x" }] as Record<string, string>[]) expect((await v.page(PageMerci, {}, recherche)).vers).toBe("/famille/abonnement");
    const s = donnees(await v.action(actions.preparer, formulaire())) as { session: string };
    expect((await v.page(PageMerci, {}, { session: s.session })).vers).toBe("/famille/abonnement/paiement");
    expect((await acces(id)).famille).toBe("gratuite");
  });
  it("la session d'une autre personne : inconnue, et on ne peut pas la confirmer", async () => {
    const [a, b] = [await neuve(), await neuve()];
    const s = donnees(await a.v.action(actions.preparer, formulaire())) as { session: string; secret: string };
    expect(donnees(await b.v.action(actions.suivre, { session: s.session, offre: "famille" }))).toEqual({ etat: "inconnue" });
    expect(donnees(await b.v.action(actions.confirmerEssai, { secret: s.secret, carte: "accepte", approuve: "oui" }))).toEqual({ etat: "expiree" });
    expect(donnees(await a.v.action(actions.confirmerEssai, { secret: s.secret, carte: "accepte", approuve: "oui" }))).toEqual({ etat: "fini" });
    await outils.attendre();
    expect(donnees(await a.v.action(actions.suivre, { session: s.session, offre: "famille" }))).toEqual({ etat: "ok" });
    expect((await acces(b.id)).famille).toBe("gratuite");
  });
  it("carte refusée : rien n'est ouvert, et la même session peut resservir", async () => {
    const { id, v } = await neuve();
    const s = donnees(await v.action(actions.preparer, formulaire())) as { secret: string };
    expect(confirmerEssai(s.secret, "refuse", true)).toBe("refus");
    expect((await acces(id)).famille).toBe("gratuite");
    expect(confirmerEssai(s.secret, "accepte", true)).toBe("fini");
    await outils.attendre();
    expect((await acces(id)).famille).toBe("famille");
  });
});

describe("gérer", () => {
  it("la gestion montre les taxes de la province, la carte et le reçu", async () => {
    const u = await personne(p);
    await abonner(u, { province: "ON", codePostal: "M5V 2T6" });
    const vue = await lire(u, (tx) => lireAbonnement(tx, { userId: u }, "famille", outils.maintenant()));
    expect(vue).toMatchObject({ carte: { fin: "4242" }, abonnement: { montant: "7,90 $", etat: { genre: "actif" } }, recus: [{ montant: "7,90 $", etat: "payee" }] });
  });
  it("arrêter puis reprendre, en un geste chacun ; le second clic ne casse rien", async () => {
    const { id, v } = await neuve();
    await abonner(id);
    for (let i = 0; i < 2; i++) expect((await v.action(actions.arreterAbonnement, { offre: "famille", raison: "" })).vers).toBe("/famille/abonnement/arreter/confirme");
    expect((await lire(id, (tx) => lireAbonnement(tx, { userId: id }, "famille", outils.maintenant()))).abonnement?.etat.genre).toBe("arret");
    expect((await v.action(actions.reprendreAbonnement, { offre: "famille" })).vers).toBe("/famille/abonnement");
    expect((await etat(p, id)).abonnements[0]).toMatchObject({ status: "actif", cancelAt: null });
  });
  it("paiement en retard : le montant dû et les prochains essais viennent de la base", async () => {
    const u = await personne(p);
    await abonner(u, {}, "echoue_ensuite");
    outils.avancer(31);
    await outils.attendre();
    const r = await lire(u, (tx) => lireRetard(tx, { userId: u }, "famille", outils.maintenant()));
    expect(r).toMatchObject({ total: "8,04 $" });
    expect(r!.essais).toMatch(/^le .+/);
  });
  it("régler sans retard : rien à ouvrir", async () => {
    const { id, v } = await neuve();
    await abonner(id);
    expect(donnees(await v.action(actions.ouvrirCarte, { offre: "famille", but: "regler" }))).toEqual({ etat: "absent" });
    expect(donnees(await v.action(actions.ouvrirCarte, { offre: "famille", but: "carte" }))).toMatchObject({ etat: "prete" });
  });
});

describe("reçu", () => {
  it("à soi seulement, à l'écran comme en PDF", async () => {
    const [a, b] = [await neuve(), await neuve()];
    await abonner(a.id);
    const numero = (await etat(p, a.id)).factures[0]!.number;
    expect(await lire(a.id, (tx) => lireRecu(tx, { userId: a.id }, numero))).toMatchObject({ numero, sousTotal: "6,99 $", total: "8,04 $", taxes: [{ montant: "0,35 $" }, { montant: "0,70 $" }] });
    expect(await lire(b.id, (tx) => lireRecu(tx, { userId: b.id }, numero))).toBeNull();
    const bon = await a.v.route(pdf, { params: { numero } });
    expect([bon.status, bon.headers.get("content-type")]).toEqual([200, "application/pdf"]);
    expect((await b.v.route(pdf, { params: { numero } })).status).toBe(404);
  });
  it("vendeur inconnu : repère visible ici, reçu bloqué en ligne", () => {
    const v = vendeur();
    expect(v.complet).toBe(false);
    expect(`${v.nom} ${v.taxes}`).toContain("[");
    const avant = { ...process.env };
    try {
      Object.assign(process.env, { VERCEL_ENV: "production", VERCEL: "1", NODE_ENV: "production" });
      expect(recuPermis({ complet: false })).toBe(false);
      expect(recuPermis({ complet: true })).toBe(true);
    } finally {
      for (const cle of ["VERCEL_ENV", "VERCEL", "NODE_ENV"]) if (avant[cle] === undefined) delete process.env[cle];
        else Object.assign(process.env, { [cle]: avant[cle] });
    }
  });
});

describe("remboursement", () => {
  const demandes = (facture: string) => p.db.select().from(t.refunds).where(eq(t.refunds.invoiceId, facture));
  it("deux demandes au même instant : une seule ligne, au montant de la facture", async () => {
    const { id, v } = await neuve();
    await abonner(id);
    const facture = (await etat(p, id)).factures[0]!.id;
    const envoyer = () => v.action(actions.demanderRemboursement, { facture, raison: "change_avis", montant: 999999 });
    expect((await Promise.all([envoyer(), envoyer()])).map((r) => r.vers)).toEqual(["/famille/abonnement/remboursement/envoye", "/famille/abonnement/remboursement/envoye"]);
    expect(await demandes(facture)).toEqual([expect.objectContaining({ amountCents: 804, status: "demande" })]);
    expect(await lire(id, (tx) => lireRemboursables(tx, { userId: id }))).toEqual([]);
  });
  it("l'équipe : rôle, motif, plafond, un seul effet, journal", async () => {
    const u = await personne(p);
    await abonner(u);
    const paiement = (await etat(p, u)).factures[0]!.id;
    const finance = (await equipeConnectee(m.courriel("finance"))).v;
    const support = (await equipeConnectee(m.courriel("support"))).v;
    const base = { paiement, part: "partie", montant: "2,00", vu: 804, raison: "panne", motif: "Panne du 3" };
    expect((await support.action(rembourser, base)).reponse?.etat).not.toBe("ok");
    expect((await finance.action(rembourser, { ...base, motif: "" })).reponse?.etat).toBe("invalide");
    expect((await finance.action(rembourser, { ...base, montant: "0" })).reponse?.etat).toBe("invalide");
    expect(donnees(await finance.action(rembourser, { ...base, montant: "8,05" }))).toMatchObject({ etat: "trop", reste: 804 });
    expect(await demandes(paiement)).toEqual([]);
    const deux = await Promise.all([finance.action(rembourser, base), finance.action(rembourser, base)]);
    await outils.attendre();
    expect(deux.filter((r) => r.vers === `/admin/paiements/${paiement}/rembourse`)).toHaveLength(1);
    expect(await demandes(paiement)).toEqual([expect.objectContaining({ amountCents: 200, status: "rembourse", details: "Panne du 3" })]);
    expect((await acces(u)).famille).toBe("famille");
    const journal = await p.db.select().from(t.auditLog).where(and(eq(t.auditLog.action, "paiement_rembourse"), eq(t.auditLog.targetId, paiement)));
    expect(journal).toHaveLength(1);
  });
});
