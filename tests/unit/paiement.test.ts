import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { calculerDevis, periodeSuivante, PRIX } from "@/ecrans/pay/prix";
import { calculerLicence } from "@/ecrans/site/licence";
import { passerelleEssai } from "@/server/paiement/essai";
import { PaiementRefuse, TYPES_MESSAGES } from "@/server/paiement/passerelle";
import { passerelleStripe, VERSION_API } from "@/server/paiement/stripe";
import { examiner, lireReglages, type Reglages } from "@/server/securite/env";

const S = (c: string) => c.repeat(40);
// Des clés inventées, assemblées ici : aucune ne ressemble à un secret dans le dépôt.
const cle = (genre: string, mode: string) => [genre, mode, "inventee123"].join("_");
const stripe = (mode: string) => ({ STRIPE_SECRET_KEY: cle("sk", mode), STRIPE_PUBLISHABLE_KEY: cle("pk", mode), STRIPE_WEBHOOK_SECRET: "whsec_inventee123", STRIPE_PRIX_FAMILLE_MOIS: "price_fm", STRIPE_PRIX_FAMILLE_AN: "price_fa", STRIPE_PRIX_PRO_MOIS: "price_pm", STRIPE_PRIX_PRO_AN: "price_pa" });
const vendeur = { VENDEUR_NOM: "Vendeur inventé", VENDEUR_ADRESSE: "1, rue d'essai", VENDEUR_TPS: "essai", VENDEUR_TVQ: "essai" };
const enLigne = { NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production", APP_URL: "https://architect.exemple.ca", AUTH_SECRET: S("a"), HMAC_SECRET: S("b"), RESEND_API_KEY: "cle-de-test", EMAIL_FROM: "a@exemple.ca", DATABASE_URL: "x", DATABASE_URL_AUTH: "x", CRON_SECRET: S("c") };
const local = { NODE_ENV: "development", AUTH_SECRET: S("a"), HMAC_SECRET: S("b") };

describe("clés de Stripe au démarrage", () => {
  const message = (env: Record<string, string>) => {
    try {
      lireReglages(env);
      return "";
    } catch (e) {
      return String(e);
    }
  };
  it.each([
    ["sur un ordinateur", local],
    ["en préversion", { ...enLigne, VERCEL_ENV: "preview" }],
  ])("une vraie clé empêche le démarrage : %s", (_, env) => {
    const m = message({ ...env, ...stripe("live"), ...vendeur });
    expect(m).toContain("interdite hors production");
    expect(m).not.toContain("inventee");
    // Même seule, ou rangée sous un autre nom.
    expect(message({ ...env, AUTRE: cle("rk", "live") })).toContain("AUTRE");
  });
  it("une clé d'essai sert hors production, jamais en production", () => {
    expect(message({ ...local, ...stripe("test") })).toBe("");
    const { reglages, soucis } = examiner({ ...enLigne, ...stripe("test"), ...vendeur });
    expect(reglages.STRIPE_SECRET_KEY).toBeUndefined();
    expect(soucis.find((s) => s.nom === "STRIPE_SECRET_KEY")?.probleme).toContain("interdite en production");
  });
  it("en production : tout ou rien, et le vendeur obligatoire", () => {
    const lire = (plus: Record<string, string>) => {
      const { reglages, soucis } = examiner({ ...enLigne, ...plus });
      return { cle: reglages.STRIPE_SECRET_KEY, manques: soucis.filter((s) => s.effet === "paiement").map((s) => s.nom) };
    };
    expect(lire({}).cle).toBeUndefined();
    expect(lire({ ...stripe("live"), ...vendeur })).toEqual({ cle: cle("sk", "live"), manques: [] });
    // Incomplet : le paiement reste fermé, le site démarre.
    expect(lire({ ...stripe("live") })).toEqual({ cle: undefined, manques: ["VENDEUR_NOM", "VENDEUR_ADRESSE", "VENDEUR_TPS", "VENDEUR_TVQ"] });
    expect(lire({ ...stripe("live"), ...vendeur, STRIPE_WEBHOOK_SECRET: "" })).toEqual({ cle: undefined, manques: ["STRIPE_WEBHOOK_SECRET"] });
  });
  it("le double ne s'ouvre pas en ligne", async () => {
    const avant = { ...process.env };
    process.env.VERCEL = "1";
    try {
      await expect(passerelleEssai().lireClient("x")).rejects.toThrow("interdit en ligne");
      expect(passerelleEssai().verifierMessage("{}", "t=1,v1=x")).toBeNull();
    } finally {
      process.env = avant;
    }
  });
});

describe("montants", () => {
  it("les trois exemples du document", () => {
    expect([calculerDevis("famille", "mois", "QC").total, calculerDevis("pro", "mois", "QC").total, calculerLicence(340, "QC").total]).toEqual([804, 1034, 195_458]);
    expect(calculerDevis("famille", "mois", "QC").taxes.map((x) => x.cents)).toEqual([35, 70]);
    expect(calculerDevis("pro", "mois", "QC").taxes.map((x) => x.cents)).toEqual([45, 90]);
    expect(PRIX).toEqual({ famille: { mois: 699, an: 6990 }, pro: { mois: 899, an: 8990 } });
  });
  it("un mois commencé le 31 finit au dernier jour du suivant", () => {
    const suite = (d: string, r: "mois" | "an") => periodeSuivante(new Date(`${d}T12:00:00Z`), r).toISOString().slice(0, 10);
    expect([suite("2027-01-31", "mois"), suite("2026-12-29", "mois"), suite("2028-02-29", "an")]).toEqual(["2027-02-28", "2027-01-29", "2029-02-28"]);
  });
});

/** Répond à la place de Stripe, avec les formes de sa documentation. Aucune requête ne sort. */
function faux(reponses: Record<string, unknown>, statut = 200) {
  const vues: { methode: string; chemin: string; corps: URLSearchParams; entetes: Headers }[] = [];
  const http = Stripe.createFetchHttpClient((async (adresse: string | URL, o: RequestInit) => {
    const u = new URL(String(adresse));
    vues.push({ methode: o.method ?? "GET", chemin: u.pathname, corps: new URLSearchParams(typeof o.body === "string" ? o.body : u.search), entetes: new Headers(o.headers as HeadersInit) });
    const r = reponses[u.pathname];
    return new Response(JSON.stringify(r ?? { error: { type: "invalid_request_error", message: "absent" } }), { status: r ? statut : 404, headers: { "content-type": "application/json" } });
  }) as typeof fetch);
  return { vues, p: passerelleStripe({ ...stripe("test") } as unknown as Reglages, http) };
}
const liste = (...data: unknown[]) => ({ object: "list", has_more: false, url: "/", data });

describe("vraie passerelle, réponses imitées", () => {
  const session = { id: "cs_1", object: "checkout.session", customer: "cus_1", status: "open", client_secret: "cs_1_secret", metadata: { but: "abonner", empreinte: "e" }, amount_subtotal: 699, amount_total: 804, total_details: { amount_discount: 0, amount_tax: 105 }, automatic_tax: { enabled: true, status: "complete" }, setup_intent: null };
  it("crée une session : champs actuels, prix du serveur, taxe automatique, clé d'idempotence", async () => {
    const { p, vues } = faux({ "/v1/checkout/sessions": session });
    const s = await p.creerSession({ cle: "cle-1", client: "cus_1", offre: "famille", rythme: "mois", promo: null, empreinte: "e", retour: "https://x.ca/merci" });
    expect(s).toMatchObject({ etat: "ouverte", secret: "cs_1_secret", sousTotal: 699, taxes: 105, total: 804 });
    const v = vues[0]!;
    expect(Object.fromEntries(v.corps)).toMatchObject({ ui_mode: "elements", mode: "subscription", customer: "cus_1", "line_items[0][price]": "price_fm", "automatic_tax[enabled]": "true", "allowed_payment_method_types[0]": "card" });
    expect([...v.corps.keys()].some((k) => k.startsWith("payment_method_types"))).toBe(false);
    expect(v.entetes.get("idempotency-key")).toBe("cle-1");
    expect(v.entetes.get("stripe-version")).toBe(VERSION_API);
  });
  it("lit un client : période sur la ligne, taxes par genre, carte, remboursement", async () => {
    const { p } = faux({
      "/v1/subscriptions": liste({ id: "sub_1", object: "subscription", status: "past_due", created: 1000, ended_at: null, cancel_at: null, cancel_at_period_end: false, default_payment_method: { id: "pm_1", card: { brand: "visa", last4: "4242", exp_month: 12, exp_year: 2030 } }, items: liste({ id: "si_1", current_period_start: 2000, current_period_end: 3000, price: { id: "price_pa", unit_amount: 8990, recurring: { interval: "year" } } }) }),
      "/v1/invoices": liste({ id: "in_1", object: "invoice", status: "paid", total: 7234, created: 1, attempt_count: 1, next_payment_attempt: null, period_start: 1, period_end: 2, parent: { type: "subscription_details", subscription_details: { subscription: "sub_1" } }, status_transitions: { finalized_at: 5, paid_at: 6 }, total_discount_amounts: [], total_taxes: [{ amount: 315, tax_rate_details: { tax_rate: "txr_g" } }, { amount: 628, tax_rate_details: { tax_rate: "txr_q" } }], lines: liste({ amount: 6990, period: { start: 2000, end: 3000 } }, { amount: -699, period: { start: 2000, end: 2500 } }), payments: liste({ payment: { type: "payment_intent", payment_intent: "pi_1" } }) }),
      "/v1/charges": liste({ id: "ch_1", object: "charge", status: "succeeded", payment_intent: "pi_1", amount_refunded: 100, payment_method_details: { card: { last4: "4242" } } }),
      "/v1/refunds": liste({ id: "re_1", object: "refund", amount: 100, status: "succeeded", metadata: { demande: "d1" } }),
      "/v1/tax_rates/txr_g": { id: "txr_g", tax_type: "gst" },
      "/v1/tax_rates/txr_q": { id: "txr_q", tax_type: "qst" },
    });
    const { abonnements, factures } = await p.lireClient("cus_1");
    expect(abonnements[0]).toMatchObject({ offre: "pro", rythme: "an", prixCents: 8990, etat: "echec", debut: new Date(2_000_000), fin: new Date(3_000_000), carte: { fin4: "4242" } });
    expect(factures[0]).toMatchObject({ abonnement: "sub_1", etat: "payee", sousTotal: 6990, credit: 699, tps: 315, tvq: 628, tvh: 0, total: 7234, fin4: "4242", remboursements: [{ id: "re_1", cents: 100, etat: "rembourse", demande: "d1" }] });
  });
  it("une banque qui refuse donne un refus, pas une panne", async () => {
    const { p } = faux({ "/v1/invoices/in_1/pay": { error: { type: "card_error", code: "card_declined", message: "non" } } }, 402);
    await expect(p.payerFacture("in_1", "pm_1", "c")).rejects.toBeInstanceOf(PaiementRefuse);
  });
  it("un remboursement déjà fait se retrouve par sa demande, sans en créer un autre", async () => {
    const { p, vues } = faux({ "/v1/invoice_payments": liste({ payment: { type: "payment_intent", payment_intent: "pi_1" } }), "/v1/refunds": liste({ id: "re_1", amount: 804, status: "pending", metadata: { demande: "d1" } }) });
    expect(await p.rembourser({ facture: "in_1", cents: 804, demande: "d1" })).toMatchObject({ id: "re_1", etat: "transmis" });
    expect(vues.filter((v) => v.methode === "POST")).toEqual([]);
  });
  it("licence d'école : nombre et prix de la facture, une seule devise, et notre numéro interne seulement", async () => {
    const { p, vues } = faux({ "/v1/checkout/sessions": { ...session, metadata: { but: "licence", empreinte: "f-1" }, amount_subtotal: 170_000, amount_total: 195_458, total_details: { amount_discount: 0, amount_tax: 25_458 } }, "/v1/customers": { id: "cus_2" } });
    const s = await p.creerSessionLicence({ cle: "cle-2", client: "cus_1", facture: "f-1", eleves: 340, prixEleve: 500, nom: "Licence école, 340 élèves", retour: "https://x.ca/merci" });
    expect(s).toMatchObject({ but: "licence", empreinte: "f-1", total: 195_458 });
    const v = Object.fromEntries(vues[0]!.corps);
    expect(v).toMatchObject({ ui_mode: "elements", mode: "payment", "line_items[0][quantity]": "340", "line_items[0][price_data][unit_amount]": "500", "line_items[0][price_data][currency]": "cad", "line_items[0][price_data][tax_behavior]": "exclusive", "automatic_tax[enabled]": "true", "adaptive_pricing[enabled]": "false", "payment_intent_data[metadata][facture]": "f-1" });
    // Une école sans code postal : le pays et la province suffisent.
    await p.creerClient({ cle: "c", courriel: "a@exemple.ca", province: "QC", codePostal: null });
    const c = Object.fromEntries(vues[1]!.corps);
    expect(c).toMatchObject({ "address[country]": "CA", "address[state]": "QC" });
    expect(Object.keys(c)).not.toContain("address[postal_code]");
  });
  it("lit les paiements uniques réussis, et rend un paiement par son propre numéro", async () => {
    const paye = { id: "pi_1", object: "payment_intent", status: "succeeded", amount_received: 195_458, created: 5, metadata: { facture: "f-1" }, latest_charge: { id: "ch_1", created: 6, payment_method_details: { card: { last4: "4242" } } } };
    const { p, vues } = faux({ "/v1/payment_intents": liste(paye, { ...paye, id: "pi_2", status: "requires_payment_method" }, { ...paye, id: "pi_3", metadata: {} }), "/v1/refunds": liste({ id: "re_1", amount: 500, status: "succeeded", metadata: { demande: "d1" } }) });
    expect(await p.paiementsDe("cus_1")).toEqual([{ id: "pi_1", facture: "f-1", cents: 195_458, le: new Date(6000), fin4: "4242", remboursements: [{ id: "re_1", cents: 500, etat: "rembourse", demande: "d1" }] }]);
    expect(await p.rembourser({ facture: "pi_1", cents: 500, demande: "d1" })).toMatchObject({ id: "re_1" });
    expect(vues.some((x) => x.methode === "POST")).toBe(false);
  });
  it("vérifie la signature avec la bibliothèque officielle", () => {
    const { p } = faux({});
    const texte = JSON.stringify({ id: "evt_1", object: "event", type: "invoice.paid", data: { object: { id: "in_1", object: "invoice", customer: "cus_1" } } });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload: texte, secret: "whsec_inventee123" });
    expect(p.verifierMessage(texte, signature)).toEqual({ id: "evt_1", type: "invoice.paid", client: "cus_1", charge: null, facture: "in_1", session: null });
    expect(p.verifierMessage(`${texte} `, signature)).toBeNull();
  });
  it("tous les messages du document sont traités", () => {
    for (const x of ["checkout.session.completed", "invoice.paid", "invoice.payment_failed", "invoice.payment_action_required", "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted", "charge.refunded", "charge.dispute.created"]) expect(TYPES_MESSAGES).toContain(x);
  });
});
