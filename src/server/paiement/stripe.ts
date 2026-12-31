import "server-only";
import Stripe from "stripe";
import type { Province } from "@/ecrans/site/licence";
import { OFFRES, RYTHMES, type Offre, type Rythme } from "@/ecrans/pay/prix";
import { reglages, type Reglages } from "@/server/securite/env";
import { PaiementRefuse, TYPES_MESSAGES, type AbonnementLu, type Apercu, type BoutDeSession, type CarteLue, type FactureLue, type MessageLu, type PaiementLu, type Passerelle, type RemboursementLu, type SessionLue } from "./passerelle";

// Le vrai Stripe. Version de l'interface figée avec la bibliothèque : un changement de noms de champs passe par une mise à jour voulue.
// Aucun nom, aucun courriel et aucun texte n'entre dans une clé d'idempotence, une métadonnée ou un journal.
export const VERSION_API = "2026-12-16.endive";

const date = (s: number) => new Date(s * 1000);
const dateOu = (s: number | null | undefined) => (s ? date(s) : null);
const secondes = (d: Date) => Math.floor(d.getTime() / 1000);
const idDe = (x: string | { id: string } | null | undefined): string | null => (typeof x === "string" ? x : (x?.id ?? null));
const RAISONS: Record<string, Stripe.SubscriptionUpdateParams.CancellationDetails.Feedback> = { prix: "too_expensive", peu_utilise: "unused", manque: "missing_features", ecole: "switched_service", autre: "other" };

const carteDe = (m: string | Stripe.PaymentMethod | null | undefined): CarteLue | null =>
  m && typeof m !== "string" && m.card ? { marque: m.card.brand, fin4: m.card.last4, mois: m.card.exp_month, annee: m.card.exp_year } : null;

const etatAbonnement = (s: Stripe.Subscription.Status): AbonnementLu["etat"] =>
  s === "active" || s === "trialing" ? "actif" : s === "past_due" || s === "unpaid" ? "echec" : s === "incomplete" ? "incomplet" : "arrete";
const etatRemboursement = (s: string | null): RemboursementLu["etat"] => (s === "succeeded" ? "rembourse" : s === "failed" || s === "canceled" ? "refuse" : "transmis");
const lireRemboursement = (r: Stripe.Refund): RemboursementLu => ({ id: r.id, cents: r.amount, etat: etatRemboursement(r.status), demande: r.metadata?.demande ?? null });

/** Ce qu'il faut d'un message pour savoir quel client relire. Jamais son contenu : l'état se relit chez Stripe. */
export function lireMessage(e: Stripe.Event): MessageLu {
  const o = e.data.object as unknown as { object: string; id: string; customer?: string | { id: string } | null; charge?: string | { id: string } | null };
  return { id: e.id, type: e.type, client: idDe(o.customer), charge: o.object === "charge" ? o.id : idDe(o.charge), facture: o.object === "invoice" ? o.id : null, session: o.object === "checkout.session" ? o.id : null };
}

/** `http` : seulement pour les tests, qui répondent à la place de Stripe. */
export function passerelleStripe(r: Reglages = reglages(), http?: Stripe.HttpClient): Passerelle {
  const cle = r.STRIPE_SECRET_KEY;
  const secretMessages = r.STRIPE_WEBHOOK_SECRET;
  if (!cle || !secretMessages) throw new Error("Stripe non configuré");
  const s = new Stripe(cle, { apiVersion: VERSION_API, maxNetworkRetries: 2, timeout: 10_000, telemetry: false, ...(http ? { httpClient: http } : {}) });
  const prix: Record<Offre, Record<Rythme, string>> = {
    famille: { mois: r.STRIPE_PRIX_FAMILLE_MOIS!, an: r.STRIPE_PRIX_FAMILLE_AN! },
    pro: { mois: r.STRIPE_PRIX_PRO_MOIS!, an: r.STRIPE_PRIX_PRO_AN! },
  };
  const offreDe = (p: string): Offre | null => OFFRES.find((o) => RYTHMES.some((x) => prix[o][x] === p)) ?? null;

  const taux = new Map<string, Promise<Stripe.TaxRate>>();
  const lireTaux = (id: string) => {
    let t = taux.get(id);
    if (!t) {
      t = s.taxRates.retrieve(id);
      taux.set(id, t);
      t.catch(() => taux.delete(id));
    }
    return t;
  };

  const lireAbonnement = (a: Stripe.Subscription): AbonnementLu => {
    const ligne = a.items.data[0];
    if (!ligne) throw new Error("Abonnement sans ligne");
    return {
      id: a.id,
      offre: offreDe(ligne.price.id),
      rythme: ligne.price.recurring?.interval === "year" ? "an" : "mois",
      prixCents: ligne.price.unit_amount ?? 0,
      etat: etatAbonnement(a.status),
      debut: date(ligne.current_period_start),
      fin: date(ligne.current_period_end),
      arret: a.cancel_at_period_end ? date(ligne.current_period_end) : dateOu(a.cancel_at),
      finiLe: dateOu(a.ended_at),
      cree: date(a.created),
      carte: carteDe(a.default_payment_method),
    };
  };

  async function lireFacture(f: Stripe.Invoice, charges: readonly Stripe.Charge[]): Promise<FactureLue> {
    const lignes = f.lines.data;
    const sousTotal = lignes.filter((l) => l.amount > 0).reduce((n, l) => n + l.amount, 0);
    const rabais = (f.total_discount_amounts ?? []).reduce((n, x) => n + x.amount, 0);
    const credit = rabais - lignes.filter((l) => l.amount < 0).reduce((n, l) => n + l.amount, 0);
    const taxes = { tps: 0, tvq: 0, tvh: 0 };
    for (const x of f.total_taxes ?? []) {
      if (!x.amount) continue;
      const genre = x.tax_rate_details ? (await lireTaux(x.tax_rate_details.tax_rate)).tax_type : null;
      if (genre === "gst") taxes.tps += x.amount;
      else if (genre === "hst") taxes.tvh += x.amount;
      else if (genre === "qst" || genre === "pst" || genre === "rst") taxes.tvq += x.amount;
      else throw new Error("Taxe inconnue");
    }
    const intentions = new Set((f.payments?.data ?? []).map((p) => idDe(p.payment.payment_intent)).filter((x) => x !== null));
    const payees = charges.filter((c) => c.status === "succeeded" && intentions.has(idDe(c.payment_intent) ?? ""));
    const remboursements: RemboursementLu[] = [];
    for (const c of payees) if (c.amount_refunded > 0) for await (const x of s.refunds.list({ charge: c.id, limit: 100 })) remboursements.push(lireRemboursement(x));
    const periode = lignes.filter((l) => l.amount >= 0).sort((a, b) => b.period.end - a.period.end)[0]?.period ?? { start: f.period_start, end: f.period_end };
    return {
      id: f.id,
      abonnement: idDe(f.parent?.subscription_details?.subscription),
      etat: f.status === "paid" ? "payee" : f.status === "open" ? "ouverte" : f.status === "draft" ? "brouillon" : "annulee",
      sousTotal,
      credit,
      ...taxes,
      total: f.total,
      debut: date(periode.start),
      fin: date(periode.end),
      emiseLe: date(f.status_transitions.finalized_at ?? f.created),
      payeeLe: dateOu(f.status_transitions.paid_at),
      essais: f.attempt_count,
      prochainEssai: dateOu(f.next_payment_attempt),
      fin4: payees[0]?.payment_method_details?.card?.last4 ?? null,
      remboursements,
    };
  }

  const lireSession = (x: Stripe.Checkout.Session): SessionLue => {
    const i = x.setup_intent;
    return {
      id: x.id,
      client: idDe(x.customer) ?? "",
      but: (x.metadata?.but as BoutDeSession | undefined) ?? "abonner",
      etat: x.status === "open" ? "ouverte" : x.status === "complete" ? "finie" : "expiree",
      secret: x.client_secret,
      empreinte: x.metadata?.empreinte ?? "",
      moyen: i && typeof i !== "string" && i.status === "succeeded" ? idDe(i.payment_method) : null,
      sousTotal: x.amount_subtotal,
      rabais: x.total_details?.amount_discount ?? null,
      taxes: x.automatic_tax.status === "complete" ? (x.total_details?.amount_tax ?? null) : null,
      total: x.automatic_tax.status === "complete" ? x.amount_total : null,
    };
  };

  /** Une banque qui refuse, ou qui demande une vérification qu'on ne peut pas montrer ici. */
  async function payer<T>(f: () => Promise<T>): Promise<T> {
    try {
      return await f();
    } catch (e) {
      if (e instanceof Stripe.errors.StripeError && e.statusCode === 402) throw new PaiementRefuse();
      throw e;
    }
  }
  // Au Canada, Stripe calcule les taxes avec la province : une école sans code postal peut payer.
  const adresse = (province: Province, codePostal: string | null) => ({ country: "CA", state: province, ...(codePostal ? { postal_code: codePostal } : {}) });
  const ligneDe = async (abonnement: string) => {
    const l = (await s.subscriptions.retrieve(abonnement)).items.data[0];
    if (!l) throw new Error("Abonnement sans ligne");
    return l.id;
  };
  /** Une session se ferme seule après une heure : rien ne traîne. */
  const dansUneHeure = () => Math.floor(Date.now() / 1000) + 3600;

  return {
    genre: "stripe",
    clePublique: r.STRIPE_PUBLISHABLE_KEY ?? null,

    creerClient: async (o) => (await s.customers.create({ email: o.courriel, address: adresse(o.province, o.codePostal), preferred_locales: ["fr-CA"] }, { idempotencyKey: o.cle })).id,
    modifierClient: async (id, o) => void (await s.customers.update(id, { email: o.courriel, address: adresse(o.province, o.codePostal) })),
    async lireClient(client) {
      const [abonnements, factures, charges] = await Promise.all([
        s.subscriptions.list({ customer: client, status: "all", limit: 20, expand: ["data.default_payment_method"] }),
        s.invoices.list({ customer: client, limit: 24, expand: ["data.payments"] }),
        s.charges.list({ customer: client, limit: 100 }),
      ]);
      return { abonnements: abonnements.data.map(lireAbonnement), factures: await Promise.all(factures.data.map((f) => lireFacture(f, charges.data))) };
    },

    sessionsOuvertes: async (client) => (await s.checkout.sessions.list({ customer: client, status: "open", limit: 20 })).data.map(lireSession),
    creerSession: async (o) =>
      lireSession(
        await s.checkout.sessions.create(
          {
            ui_mode: "elements",
            mode: "subscription",
            customer: o.client,
            line_items: [{ price: prix[o.offre][o.rythme], quantity: 1 }],
            // L'adresse du client est déjà chez Stripe, écrite par le serveur : le navigateur ne choisit pas ses taxes.
            automatic_tax: { enabled: true },
            // Une carte, avec Apple Pay et Google Pay sur un appareil compatible. Pas de paiement qui se confirme des jours plus tard.
            allowed_payment_method_types: ["card"],
            payment_method_collection: "always",
            ...(o.promo ? { discounts: [{ promotion_code: o.promo }] } : {}),
            subscription_data: { billing_mode: { type: "flexible" } },
            metadata: { but: "abonner", empreinte: o.empreinte },
            return_url: o.retour,
            expires_at: dansUneHeure(),
          },
          { idempotencyKey: o.cle },
        ),
      ),
    creerSessionCarte: async (o) =>
      lireSession(await s.checkout.sessions.create({ ui_mode: "elements", mode: "setup", currency: "cad", customer: o.client, allowed_payment_method_types: ["card"], metadata: { but: o.but, empreinte: o.empreinte }, return_url: o.retour, expires_at: dansUneHeure() }, { idempotencyKey: o.cle })),
    creerSessionLicence: async (o) =>
      lireSession(
        await s.checkout.sessions.create(
          {
            ui_mode: "elements",
            mode: "payment",
            customer: o.client,
            line_items: [{ quantity: o.eleves, price_data: { currency: "cad", unit_amount: o.prixEleve, tax_behavior: "exclusive", product_data: { name: o.nom } } }],
            automatic_tax: { enabled: true },
            allowed_payment_method_types: ["card"],
            // La facture est en dollars canadiens : aucune conversion.
            adaptive_pricing: { enabled: false },
            // Notre numéro interne seulement : ni nom, ni école. Il relie le paiement à sa facture, même si la session s'oublie.
            payment_intent_data: { metadata: { facture: o.facture } },
            metadata: { but: "licence", empreinte: o.facture },
            return_url: o.retour,
            expires_at: dansUneHeure(),
          },
          { idempotencyKey: o.cle },
        ),
      ),
    async paiementsDe(client) {
      const l: PaiementLu[] = [];
      for await (const x of s.paymentIntents.list({ customer: client, limit: 100, expand: ["data.latest_charge"] })) {
        const facture = x.metadata.facture;
        if (x.status !== "succeeded" || !facture) continue;
        const c = x.latest_charge && typeof x.latest_charge !== "string" ? x.latest_charge : null;
        const remboursements: RemboursementLu[] = [];
        for await (const r of s.refunds.list({ payment_intent: x.id, limit: 100 })) remboursements.push(lireRemboursement(r));
        l.push({ id: x.id, facture, cents: x.amount_received, le: date(c?.created ?? x.created), fin4: c?.payment_method_details?.card?.last4 ?? null, remboursements });
      }
      return l;
    },
    async lireSession(id) {
      try {
        return lireSession(await s.checkout.sessions.retrieve(id, { expand: ["setup_intent"] }));
      } catch (e) {
        if (e instanceof Stripe.errors.StripeError && e.statusCode === 404) return null;
        throw e;
      }
    },
    async fermerSession(id) {
      try {
        await s.checkout.sessions.expire(id);
      } catch (e) {
        // Déjà finie ou expirée : l'état se relit ensuite.
        if (!(e instanceof Stripe.errors.StripeInvalidRequestError)) throw e;
      }
    },
    async chercherPromo(code, cents) {
      const p = (await s.promotionCodes.list({ code, active: true, limit: 1, expand: ["data.promotion.coupon"] })).data[0];
      const c = p?.promotion.coupon;
      if (!p || !c || typeof c === "string" || !c.valid) return null;
      return { id: p.id, rabais: c.percent_off ? Math.round((cents * c.percent_off) / 100) : c.currency === "cad" ? Math.min(cents, c.amount_off ?? 0) : 0 };
    },

    async poserCarte(client, abonnements, moyen) {
      await s.customers.update(client, { invoice_settings: { default_payment_method: moyen } });
      // Le moyen de l'abonnement passe avant celui du client : il faut changer les deux.
      for (const a of abonnements) await s.subscriptions.update(a, { default_payment_method: moyen });
    },
    payerFacture: async (facture, moyen, cleDemande) => void (await payer(() => s.invoices.pay(facture, { payment_method: moyen }, { idempotencyKey: cleDemande }))),
    async apercuRythme(abonnement, offre, rythme, le): Promise<Apercu> {
      const f = await s.invoices.createPreview({ subscription: abonnement, subscription_details: { items: [{ id: await ligneDe(abonnement), price: prix[offre][rythme] }], proration_behavior: "always_invoice", proration_date: secondes(le) } });
      const lu = f.lines.data;
      const sousTotal = lu.filter((l) => l.amount > 0).reduce((n, l) => n + l.amount, 0);
      return { sousTotal, credit: sousTotal - f.subtotal, taxes: (f.total_taxes ?? []).reduce((n, x) => n + x.amount, 0), total: f.total };
    },
    changerRythme: async (abonnement, offre, rythme, le, cleDemande) =>
      void (await payer(async () =>
        s.subscriptions.update(
          abonnement,
          { items: [{ id: await ligneDe(abonnement), price: prix[offre][rythme] }], proration_behavior: "always_invoice", proration_date: secondes(le), payment_behavior: "error_if_incomplete" },
          { idempotencyKey: cleDemande },
        ),
      )),
    arreterEnFin: async (abonnement, raison) => void (await s.subscriptions.update(abonnement, { cancel_at_period_end: true, ...(raison ? { cancellation_details: { feedback: RAISONS[raison] ?? "other" } } : {}) })),
    reprendre: async (abonnement) => void (await s.subscriptions.update(abonnement, { cancel_at_period_end: false })),
    async annuler(abonnement) {
      const a = await s.subscriptions.retrieve(abonnement);
      if (a.status !== "canceled" && a.status !== "incomplete_expired") await s.subscriptions.cancel(abonnement, { invoice_now: false, prorate: false });
    },
    async annulerFacture(facture) {
      const f = await s.invoices.retrieve(facture);
      if (f.status === "open") await s.invoices.voidInvoice(facture);
    },
    async rembourser({ facture, cents, demande }) {
      const intention = facture.startsWith("pi_") ? facture : idDe((await s.invoicePayments.list({ invoice: facture, status: "paid", limit: 1 })).data[0]?.payment.payment_intent);
      if (!intention) throw new Error("Facture sans paiement");
      // Une clé d'idempotence s'oublie après 24 heures. La métadonnée, elle, reste.
      for await (const x of s.refunds.list({ payment_intent: intention, limit: 100 })) if (x.metadata?.demande === demande) return lireRemboursement(x);
      return lireRemboursement(await s.refunds.create({ payment_intent: intention, amount: cents, reason: "requested_by_customer", metadata: { demande } }, { idempotencyKey: `remboursement-${demande}` }));
    },

    verifierMessage(texte, signature) {
      if (!signature) return null;
      try {
        return lireMessage(s.webhooks.constructEvent(texte, signature, secretMessages));
      } catch {
        return null;
      }
    },
    async lireMessage(id) {
      try {
        return lireMessage(await s.events.retrieve(id));
      } catch (e) {
        if (e instanceof Stripe.errors.StripeError && e.statusCode === 404) return null;
        throw e;
      }
    },
    async messagesDepuis(depuis) {
      const l: MessageLu[] = [];
      for await (const e of s.events.list({ types: [...TYPES_MESSAGES], created: { gte: secondes(depuis) }, limit: 100 })) {
        l.push(lireMessage(e));
        if (l.length >= 1000) break;
      }
      return l;
    },
    clientDeCharge: async (charge) => ({ client: idDe((await s.charges.retrieve(charge)).customer) }),
    verifier: async () => void (await s.prices.retrieve(prix.famille.mois)),
  };
}
