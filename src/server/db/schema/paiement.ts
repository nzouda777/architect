import { sql } from "drizzle-orm";
import { date, index, integer, pgTable, smallint, text, uniqueIndex, uuid, boolean, char } from "drizzle-orm/pg-core";
import { choix, creeLe, identifiant, indexe, longueur, majLe, moment, parmi, PROVINCES, regle } from "./outils";
import { users } from "./identite";
import { schools } from "./ecole";

/** Le client Stripe : une personne ou une école. Aucun numéro de carte, seulement les quatre derniers chiffres. */
export const billingCustomers = pgTable(
  "billing_customers",
  {
    id: identifiant(),
    userId: uuid("user_id").unique().references(() => users.id, { onDelete: "restrict" }),
    schoolId: uuid("school_id").unique().references(() => schools.id, { onDelete: "restrict" }),
    stripeCustomerId: text("stripe_customer_id").unique(),
    billingEmail: text("billing_email").notNull(),
    province: choix("province", PROVINCES).notNull(),
    postalCode: text("postal_code"),
    paymentMethod: choix("payment_method", ["carte", "debit", "facture"]),
    cardBrand: text("card_brand"),
    cardLast4: char("card_last4", { length: 4 }),
    cardExpMonth: smallint("card_exp_month"),
    cardExpYear: smallint("card_exp_year"),
    /** Compte effacé : il reste un client sans nom ni courriel, pour garder ses factures le temps demandé par la loi. */
    anonymizedAt: moment("anonymized_at"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    parmi(t.province, PROVINCES),
    parmi(t.paymentMethod, ["carte", "debit", "facture"]),
    regle("billing_customers_titulaire_ck", sql`num_nonnulls(${t.userId}, ${t.schoolId}) = case when ${t.anonymizedAt} is null then 1 else 0 end`),
    regle("billing_customers_last4_ck", sql`${t.cardLast4} ~ '^\\d{4}$'`),
    regle("billing_customers_mois_ck", sql`${t.cardExpMonth} between 1 and 12`),
  ],
);

export const OFFRES = ["pro", "famille"] as const;
export const ETATS_ABONNEMENT = ["incomplet", "actif", "echec", "arrete"] as const;
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: identifiant(),
    customerId: uuid("customer_id").notNull().references(() => billingCustomers.id, { onDelete: "restrict" }),
    plan: choix("plan", OFFRES).notNull(),
    interval: choix("interval", ["mois", "an"]).notNull(),
    /** Prix avant taxes, en cents. */
    priceCents: integer("price_cents").notNull(),
    status: choix("status", ETATS_ABONNEMENT).notNull().default("incomplet"),
    stripeSubscriptionId: text("stripe_subscription_id").unique(),
    currentPeriodStart: moment("current_period_start"),
    /** Fin de la période payée, aussi la date du prochain paiement. */
    currentPeriodEnd: moment("current_period_end"),
    /** Arrêt demandé : l'accès reste jusqu'à la fin de la période. */
    cancelAt: moment("cancel_at"),
    cancelReason: choix("cancel_reason", ["prix", "peu_utilise", "manque", "autre", "ecole"]),
    /** Échec de paiement : accès maintenu 14 jours. */
    graceUntil: moment("grace_until"),
    nextRetryAt: moment("next_retry_at"),
    endedAt: moment("ended_at"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.customerId),
    // Un seul abonnement vivant par client et par offre.
    uniqueIndex("subscriptions_vivant_uq").on(t.customerId, t.plan).where(sql`${t.status} in ('actif', 'echec')`),
    index("subscriptions_statut_idx").on(t.status, t.currentPeriodEnd),
    parmi(t.plan, OFFRES),
    parmi(t.interval, ["mois", "an"]),
    parmi(t.status, ETATS_ABONNEMENT),
    parmi(t.cancelReason, ["prix", "peu_utilise", "manque", "autre", "ecole"]),
    regle("subscriptions_price_ck", sql`${t.priceCents} > 0`),
    regle("subscriptions_periode_ck", sql`${t.currentPeriodStart} < ${t.currentPeriodEnd}`),
  ],
);

/**
 * Un abonnement offert par l'administration. Jamais une ligne de `subscriptions` : il n'a ni prix, ni facture, ni Stripe,
 * et ne compte dans aucun revenu, reçu, relance ou courriel de paiement.
 */
export const offeredPlans = pgTable(
  "offered_plans",
  {
    id: identifiant(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    plan: choix("plan", OFFRES).notNull(),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    /** Dernier jour compris, à l'heure de Toronto. */
    endsOn: date("ends_on", { mode: "string" }).notNull(),
    /** Écrit par l'équipe, pour l'équipe : aucun écran de la personne ne le montre. */
    reason: text("reason").notNull(),
    offeredBy: uuid("offered_by").references(() => users.id, { onDelete: "set null" }),
    withdrawnAt: moment("withdrawn_at"),
    withdrawnBy: uuid("withdrawn_by").references(() => users.id, { onDelete: "set null" }),
    /** La place est libre pour un autre cadeau : celui-ci est retiré, ou fini et remplacé. */
    closedAt: moment("closed_at"),
    createdAt: creeLe(),
  },
  (t) => [
    // Un seul cadeau vivant par compte et par offre, même si deux personnes de l'équipe cliquent ensemble.
    uniqueIndex("offered_plans_vivant_uq").on(t.userId, t.plan).where(sql`${t.closedAt} is null`),
    ...indexe(t.offeredBy, t.withdrawnBy),
    index("offered_plans_compte_idx").on(t.userId, t.createdAt),
    parmi(t.plan, OFFRES),
    regle("offered_plans_dates_ck", sql`${t.startsOn} <= ${t.endsOn} and ${t.endsOn} <= ${t.startsOn} + 1100`),
    longueur(t.reason, 300),
    regle("offered_plans_retrait_ck", sql`${t.withdrawnAt} is null or ${t.closedAt} is not null`),
  ],
);

export const licences = pgTable(
  "licences",
  {
    id: identifiant(),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "restrict" }),
    seats: integer("seats").notNull(),
    pricePerSeatCents: integer("price_per_seat_cents").notNull(),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    /** Dernier jour compris. */
    endsOn: date("ends_on", { mode: "string" }).notNull(),
    status: choix("status", ["a_payer", "active", "annulee"]).notNull().default("a_payer"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.schoolId, t.endsOn),
    uniqueIndex("licences_debut_uq").on(t.schoolId, t.startsOn).where(sql`${t.status} <> 'annulee'`),
    parmi(t.status, ["a_payer", "active", "annulee"]),
    regle("licences_seats_ck", sql`${t.seats} > 0 and ${t.pricePerSeatCents} >= 0`),
    regle("licences_dates_ck", sql`${t.startsOn} < ${t.endsOn}`),
  ],
);

/** Factures d'école et reçus. Tous les montants en cents. */
export const invoices = pgTable(
  "invoices",
  {
    id: identifiant(),
    /** Numéro affiché : ARC-2026-01482, ARC-E-0148. L'adresse de la page vérifie toujours le droit. */
    number: text("number").notNull().unique(),
    customerId: uuid("customer_id").notNull().references(() => billingCustomers.id, { onDelete: "restrict" }),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id, { onDelete: "restrict" }),
    licenceId: uuid("licence_id").references(() => licences.id, { onDelete: "restrict" }),
    description: text("description").notNull(),
    periodStart: date("period_start", { mode: "string" }),
    periodEnd: date("period_end", { mode: "string" }),
    subtotalCents: integer("subtotal_cents").notNull(),
    /** Tout ce qui baisse le prix : rabais et temps non utilisé rendu. */
    creditCents: integer("credit_cents").notNull().default(0),
    /** La part de `credit_cents` qui est un rabais. Vide : Stripe ne nous a pas dit le partage. Le temps rendu est la différence. */
    discountCents: integer("discount_cents"),
    gstCents: integer("gst_cents").notNull().default(0),
    /** Taxe provinciale : TVQ au Québec, TVP ailleurs. */
    qstCents: integer("qst_cents").notNull().default(0),
    /** La TVP seule, tenue par la base d'après la province. La TVQ seule est `qst_cents - pst_cents`. Déjà dans le total. */
    pstCents: integer("pst_cents").generatedAlwaysAs(sql`case when province = 'QC' then 0 else qst_cents end`),
    hstCents: integer("hst_cents").notNull().default(0),
    totalCents: integer("total_cents").notNull(),
    currency: choix("currency", ["CAD"]).notNull().default("CAD"),
    province: choix("province", PROVINCES).notNull(),
    purchaseOrder: text("purchase_order"),
    status: choix("status", ["ouverte", "en_attente", "payee", "echec", "remboursee", "annulee"]).notNull().default("ouverte"),
    method: choix("method", ["carte", "debit", "virement"]),
    cardLast4: char("card_last4", { length: 4 }),
    issuedAt: moment("issued_at").notNull().defaultNow(),
    dueAt: moment("due_at"),
    paidAt: moment("paid_at"),
    stripeInvoiceId: text("stripe_invoice_id").unique(),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.subscriptionId, t.licenceId),
    index("invoices_customer_id_idx").on(t.customerId, t.issuedAt),
    index("invoices_statut_idx").on(t.status, t.issuedAt),
    index("invoices_issued_at_idx").on(t.issuedAt),    parmi(t.currency, ["CAD"]),
    parmi(t.province, PROVINCES),
    parmi(t.status, ["ouverte", "en_attente", "payee", "echec", "remboursee", "annulee"]),
    parmi(t.method, ["carte", "debit", "virement"]),
    regle("invoices_montants_ck", sql`least(${t.subtotalCents}, ${t.creditCents}, ${t.gstCents}, ${t.qstCents}, ${t.hstCents}, ${t.totalCents}) >= 0`),
    regle("invoices_total_ck", sql`${t.totalCents} = ${t.subtotalCents} - ${t.creditCents} + ${t.gstCents} + ${t.qstCents} + ${t.hstCents}`),
    regle("invoices_rabais_ck", sql`${t.discountCents} between 0 and ${t.creditCents}`),
    regle("invoices_payee_ck", sql`${t.status} <> 'payee' or ${t.paidAt} is not null`),
  ],
);

export const refunds = pgTable(
  "refunds",
  {
    id: identifiant(),
    invoiceId: uuid("invoice_id").notNull().references(() => invoices.id, { onDelete: "restrict" }),
    amountCents: integer("amount_cents").notNull(),
    reason: choix("reason", ["change_avis", "double_paiement", "panne", "autre"]).notNull(),
    details: text("details"),
    status: choix("status", ["demande", "transmis", "rembourse", "refuse"]).notNull().default("demande"),
    requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
    handledBy: uuid("handled_by").references(() => users.id, { onDelete: "set null" }),
    handledAt: moment("handled_at"),
    stripeRefundId: text("stripe_refund_id").unique(),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.requestedBy, t.handledBy),
    index("refunds_invoice_id_idx").on(t.invoiceId),
    // Deux clics ne font jamais deux demandes.
    uniqueIndex("refunds_ouvert_uq").on(t.invoiceId).where(sql`${t.status} = 'demande'`),
    index("refunds_statut_idx").on(t.status, t.createdAt),
    regle("refunds_amount_ck", sql`${t.amountCents} > 0`),
    longueur(t.details, 1000, 0),
    parmi(t.reason, ["change_avis", "double_paiement", "panne", "autre"]),
    parmi(t.status, ["demande", "transmis", "rembourse", "refuse"]),
  ],
);

/** Messages de Stripe. L'identifiant de Stripe est la clé : un message reçu deux fois n'agit qu'une fois. */
export const stripeEvents = pgTable(
  "stripe_events",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    /** « Accès ouvert » : ce que l'application a fait. Jamais le contenu brut du message. */
    effect: text("effect"),
    status: choix("status", ["recu", "traite", "echec"]).notNull().default("recu"),
    receivedAt: moment("received_at").notNull().defaultNow(),
    processedAt: moment("processed_at"),
  },
  (t) => [...indexe(t.invoiceId), index("stripe_events_statut_idx").on(t.status, t.receivedAt), parmi(t.status, ["recu", "traite", "echec"])],
);

export const quotes = pgTable(
  "quotes",
  {
    id: identifiant(),
    schoolName: text("school_name").notNull(),
    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
    province: choix("province", PROVINCES).notNull(),
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    seats: integer("seats").notNull(),
    subtotalCents: integer("subtotal_cents").notNull(),
    taxCents: integer("tax_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    wantsDemo: boolean("wants_demo").notNull().default(false),
    status: choix("status", ["envoyee", "acceptee", "expiree"]).notNull().default("envoyee"),
    validUntil: moment("valid_until").notNull(),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.schoolId),
    index("quotes_statut_idx").on(t.status, t.createdAt),
    parmi(t.province, PROVINCES),
    parmi(t.status, ["envoyee", "acceptee", "expiree"]),
    regle("quotes_montants_ck", sql`${t.seats} > 0 and ${t.totalCents} = ${t.subtotalCents} + ${t.taxCents}`),
  ],
);
