import { sql } from "drizzle-orm";
import { boolean, date, index, integer, jsonb, numeric, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { choix, creeLe, identifiant, indexe, longueur, majLe, moment, parmi, regle } from "./outils";
import { users } from "./identite";
import { students } from "./ecole";

export const ESPACES = ["eleve", "enseignant", "famille", "ecole", "admin", "public"] as const;
export const RAISONS_CONNEXION = [
  "lien_demande",
  "reussi",
  "jeton_expire",
  "jeton_utilise",
  "code_faux",
  "image_fausse",
  "2fa_faux",
  "trop_dessais",
  "domaine_refuse",
  "robot",
  "compte_suspendu",
  "reseau_bloque",
] as const;

/** Chaque essai de connexion. L'application ajoute et lit ; seule la purge de 90 jours efface. */
export const authEvents = pgTable(
  "auth_events",
  {
    id: identifiant(),
    createdAt: creeLe(),
    space: choix("space", ESPACES).notNull(),
    outcome: choix("outcome", ["reussi", "echec", "bloque", "info"]).notNull(),
    reason: choix("reason", RAISONS_CONNEXION).notNull(),
    // Sans clé étrangère : le journal ne change pas quand un compte disparaît.
    userId: uuid("user_id"),
    studentId: uuid("student_id"),
    emailHmac: text("email_hmac"),
    emailMasked: text("email_masked"),
    /** Rempli pour un domaine refusé seulement : c'est lui qu'on compte dans AdmDomaines. */
    emailDomain: text("email_domain"),
    /** « FORET-28, 3 essais » : jamais un prénom. */
    subjectLabel: text("subject_label"),
    networkHmac: text("network_hmac"),
    networkPrefix: text("network_prefix"),
    country: text("country"),
    region: text("region"),
    city: text("city"),
    deviceLabel: text("device_label"),
    requestId: text("request_id"),
  },
  (t) => [
    index("auth_events_created_at_idx").on(t.createdAt.desc()),
    index("auth_events_user_id_idx").on(t.userId, t.createdAt.desc()),
    index("auth_events_reseau_idx").on(t.networkHmac, t.createdAt.desc()),
    index("auth_events_courriel_idx").on(t.emailHmac, t.createdAt.desc()),
    index("auth_events_domaine_idx").on(t.emailDomain, t.createdAt.desc()).where(sql`${t.emailDomain} is not null`),
    parmi(t.space, ESPACES),
    parmi(t.outcome, ["reussi", "echec", "bloque", "info"]),
    parmi(t.reason, RAISONS_CONNEXION),
    regle("auth_events_masque_ck", sql`${t.emailMasked} is null or ${t.emailMasked} like '%•%'`),
  ],
);

/** Actions sensibles : qui, quoi, motif, avant et après. On ajoute, on ne change jamais. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: identifiant(),
    createdAt: creeLe(),
    actorKind: choix("actor_kind", ["adulte", "equipe", "systeme"]).notNull(),
    // Sans clé étrangère : la trace survit au compte.
    actorId: uuid("actor_id"),
    action: text("action").notNull(),
    reason: text("reason"),
    targetKind: text("target_kind"),
    targetId: uuid("target_id"),
    before: jsonb("before").$type<Record<string, unknown>>(),
    after: jsonb("after").$type<Record<string, unknown>>(),
    requestId: text("request_id"),
  },
  (t) => [
    index("audit_log_created_at_idx").on(t.createdAt.desc()),
    index("audit_log_actor_id_idx").on(t.actorId, t.createdAt.desc()),
    index("audit_log_cible_idx").on(t.targetKind, t.targetId, t.createdAt.desc()),
    parmi(t.actorKind, ["adulte", "equipe", "systeme"]),
  ],
);

/** Limite d'essais de l'application. `key` est une empreinte HMAC, jamais une adresse en clair. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    action: text("action").notNull(),
    key: text("key").notNull(),
    windowStart: moment("window_start").notNull(),
    count: integer("count").notNull().default(1),
    blockedUntil: moment("blocked_until"),
    /** Blocages de suite : l'attente s'allonge. */
    strikes: integer("strikes").notNull().default(0),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.action, t.key] }), index("rate_limits_updated_at_idx").on(t.updatedAt)],
);

export const emailDomainRules = pgTable(
  "email_domain_rules",
  {
    domain: text("domain").primaryKey(),
    rule: choix("rule", ["refuse", "autorise"]).notNull(),
    origin: choix("origin", ["automatique", "equipe"]).notNull(),
    addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.addedBy),
    parmi(t.rule, ["refuse", "autorise"]),
    parmi(t.origin, ["automatique", "equipe"]),
    regle("email_domain_rules_domain_ck", sql`${t.domain} = lower(${t.domain}) and ${t.domain} !~ '[@[:space:]]'`),
  ],
);

export const networkBlocks = pgTable(
  "network_blocks",
  {
    id: identifiant(),
    networkHmac: text("network_hmac").notNull(),
    networkPrefix: text("network_prefix").notNull(),
    reason: text("reason").notNull(),
    blockedBy: uuid("blocked_by").references(() => users.id, { onDelete: "set null" }),
    startsAt: moment("starts_at").notNull().defaultNow(),
    endsAt: moment("ends_at").notNull(),
    liftedAt: moment("lifted_at"),
  },
  (t) => [
    ...indexe(t.blockedBy),
    index("network_blocks_reseau_idx").on(t.networkHmac, t.endsAt),
    regle("network_blocks_duree_ck", sql`${t.endsAt} > ${t.startsAt} and ${t.endsAt} <= ${t.startsAt} + interval '24 hours'`),
  ],
);

/** Réseaux d'écoles connues : jamais bloqués. */
export const trustedNetworks = pgTable(
  "trusted_networks",
  {
    networkHmac: text("network_hmac").primaryKey(),
    label: text("label").notNull(),
    addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.addedBy)],
);

export const GENRES_ALERTE = ["reseau_plusieurs_comptes", "compte_echecs", "admin_nouveau_pays", "domaines_temporaires", "pic_403", "incident"] as const;
export const securityAlerts = pgTable(
  "security_alerts",
  {
    id: identifiant(),
    kind: choix("kind", GENRES_ALERTE).notNull(),
    networkHmac: text("network_hmac"),
    networkPrefix: text("network_prefix"),
    details: jsonb("details").$type<Record<string, string | number>>().notNull().default({}),
    status: choix("status", ["ouverte", "ecole", "bloquee", "close"]).notNull().default("ouverte"),
    handledBy: uuid("handled_by").references(() => users.id, { onDelete: "set null" }),
    handledAt: moment("handled_at"),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.handledBy),
    index("security_alerts_statut_idx").on(t.status, t.createdAt.desc()),
    parmi(t.kind, GENRES_ALERTE),
    parmi(t.status, ["ouverte", "ecole", "bloquee", "close"]),
  ],
);

/** Copie, correction ou suppression demandée. Réponse sous 30 jours. */
export const dataRequests = pgTable(
  "data_requests",
  {
    id: identifiant(),
    kind: choix("kind", ["copie", "correction", "suppression"]).notNull(),
    requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
    studentId: uuid("student_id").references(() => students.id, { onDelete: "set null" }),
    details: text("details"),
    status: choix("status", ["recue", "en_cours", "faite", "refusee"]).notNull().default("recue"),
    dueAt: moment("due_at").notNull(),
    doneAt: moment("done_at"),
    storageKey: text("storage_key"),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.requestedBy, t.studentId),
    index("data_requests_statut_idx").on(t.status, t.dueAt),
    longueur(t.details, 1000, 0),
    parmi(t.kind, ["copie", "correction", "suppression"]),
    parmi(t.status, ["recue", "en_cours", "faite", "refusee"]),
    regle("data_requests_delai_ck", sql`${t.dueAt} <= ${t.createdAt} + interval '30 days'`),
  ],
);

/** Réglages du service, comme ceux du moteur IA, et arrêts rapides. */
export const platformSettings = pgTable(
  "platform_settings",
  {
    key: text("key").primaryKey(),
    value: jsonb("value").$type<unknown>().notNull(),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.updatedBy),
    // La relecture humaine ne se désactive pas.
    regle("platform_settings_relecture_ck", sql`${t.key} <> 'ia.relecture_obligatoire' or ${t.value} = 'true'::jsonb`),
  ],
);

/** Chiffres de l'administration, calculés chaque nuit. Aucun lien avec une personne. */
export const metricsDaily = pgTable(
  "metrics_daily",
  {
    day: date("day", { mode: "string" }).notNull(),
    metric: text("metric").notNull(),
    /** Modèle de jeu, étape ou province. Vide : total. */
    dimension: text("dimension").notNull().default(""),
    value: numeric("value", { precision: 14, scale: 2, mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.metric, t.dimension, t.day] })],
);

export const serviceChecks = pgTable(
  "service_checks",
  {
    service: text("service").primaryKey(),
    name: text("name").notNull(),
    position: integer("position").notNull(),
    status: choix("status", ["en_service", "ralenti", "en_panne"]).notNull(),
    detail: text("detail"),
    public: boolean("public").notNull().default(true),
    checkedAt: moment("checked_at").notNull(),
  },
  (t) => [parmi(t.status, ["en_service", "ralenti", "en_panne"])],
);

export const serviceIncidents = pgTable(
  "service_incidents",
  {
    id: identifiant(),
    title: text("title").notNull(),
    startedAt: moment("started_at").notNull(),
    resolvedAt: moment("resolved_at"),
  },
  (t) => [index("service_incidents_started_at_idx").on(t.startedAt.desc())],
);

/** Une tâche planifiée ne traite une période qu'une fois. */
export const jobRuns = pgTable(
  "job_runs",
  {
    id: identifiant(),
    job: text("job").notNull(),
    periodKey: text("period_key").notNull(),
    status: choix("status", ["en_cours", "fait", "echec"]).notNull().default("en_cours"),
    startedAt: moment("started_at").notNull().defaultNow(),
    finishedAt: moment("finished_at"),
  },
  (t) => [uniqueIndex("job_runs_uq").on(t.job, t.periodKey), parmi(t.status, ["en_cours", "fait", "echec"])],
);
