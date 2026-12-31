import { sql } from "drizzle-orm";
import { bigint, boolean, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { choix, creeLe, identifiant, indexe, longueur, majLe, moment, parmi, regle } from "./outils";
import { schools, students } from "./ecole";

export const ETATS_COMPTE = ["invite", "actif", "suspendu", "ferme"] as const;

/** Adultes seulement. Un élève n'a jamais de ligne ici, donc jamais de courriel. */
export const users = pgTable(
  "users",
  {
    id: identifiant(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    twoFactorEnabled: boolean("two_factor_enabled").default(false),
    createdAt: creeLe(),
    updatedAt: majLe(),
    /** Forme unique du courriel (sans `+étiquette`, sans points chez Gmail). Repère les doublons. */
    emailCanonical: text("email_canonical").unique(),
    /** « Mme Gagnon » : ce que voient les élèves. */
    displayName: text("display_name"),
    locale: choix("locale", ["fr-CA", "en-CA"]).notNull().default("fr-CA"),
    status: choix("status", ETATS_COMPTE).notNull().default("actif"),
    lastSeenAt: moment("last_seen_at"),
    /** Suppression demandée : effacement au plus tard à cette date. */
    eraseBy: moment("erase_by"),
    /** Espaces choisis par la personne à l'inscription. Ils n'ouvrent aucune donnée : la RLS décide ligne par ligne. L'espace école vient de `memberships`. */
    spaces: text("spaces").array().notNull().default(sql`'{}'::text[]`),
  },
  (t) => [
    regle("users_spaces_ck", sql`${t.spaces} <@ array['enseignant', 'famille']::text[]`),
    parmi(t.status, ETATS_COMPTE),
    parmi(t.locale, ["fr-CA", "en-CA"]),
    regle("users_email_ck", sql`${t.email} = lower(${t.email}) and char_length(${t.email}) <= 254`),
    longueur(t.name, 120, 0),
    index("users_last_seen_at_idx").on(t.lastSeenAt),
    index("users_created_at_idx").on(t.createdAt),    index("users_erase_by_idx").on(t.eraseBy).where(sql`${t.eraseBy} is not null`),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    id: identifiant(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: moment("access_token_expires_at"),
    refreshTokenExpiresAt: moment("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.userId),
    uniqueIndex("accounts_provider_account_uq").on(t.providerId, t.accountId),
    regle("accounts_mot_de_passe", sql`(${t.providerId} = 'credential') = (${t.password} is not null)`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: identifiant(),
    token: text("token").notNull().unique(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: moment("expires_at").notNull(),
    createdAt: creeLe(),
    updatedAt: majLe(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    /** Affichage de CptAppareils : « Chrome sur Windows », « Québec ». */
    deviceLabel: text("device_label"),
    region: text("region"),
    /** Dernière activité, à la minute près. `expires_at` reste la limite absolue, fixée à la connexion. */
    lastActiveAt: moment("last_active_at").notNull().defaultNow(),
    /** Double vérification réussie dans cette session. Vide : l'équipe n'a encore accès à rien. */
    mfaAt: moment("mfa_at"),
  },
  (t) => [...indexe(t.userId, t.expiresAt)],
);

/** Navigateurs déjà vus pour un compte. Un nouveau navigateur déclenche un courriel. */
export const knownDevices = pgTable(
  "known_devices",
  {
    id: identifiant(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** Empreinte du témoin posé dans le navigateur. */
    deviceHash: text("device_hash").notNull(),
    firstSeenAt: moment("first_seen_at").notNull().defaultNow(),
    lastSeenAt: moment("last_seen_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("known_devices_uq").on(t.userId, t.deviceHash), index("known_devices_vu_idx").on(t.lastSeenAt)],
);

/** Appareil familial : un parent connecté l'a ouvert à ses enfants (CptProfils). Lu seulement par les fonctions `connexion.*`. */
export const familyDevices = pgTable(
  "family_devices",
  {
    id: identifiant(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: creeLe(),
    expiresAt: moment("expires_at").notNull(),
  },
  (t) => [...indexe(t.userId, t.expiresAt)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: identifiant(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: moment("expires_at").notNull(),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [...indexe(t.identifier, t.expiresAt)],
);

export const twoFactor = pgTable(
  "two_factor",
  {
    id: identifiant(),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    verified: boolean("verified").default(true),
    failedVerificationCount: integer("failed_verification_count").default(0),
    lockedUntil: moment("locked_until"),
  },
  (t) => [...indexe(t.userId, t.secret)],
);

/** Limite propre à Better Auth (`rateLimit.storage: "database"`). Celle de l'application est `rate_limits`. */
export const authRateLimits = pgTable("auth_rate_limits", {
  id: identifiant(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const ROLES_ECOLE = ["enseignant", "direction"] as const;
export const memberships = pgTable(
  "memberships",
  {
    id: identifiant(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    role: choix("role", ROLES_ECOLE).notNull(),
    status: choix("status", ["invite", "actif", "retire"]).notNull().default("actif"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.userId, t.schoolId),
    uniqueIndex("memberships_uq").on(t.userId, t.schoolId, t.role),
    parmi(t.role, ROLES_ECOLE),
    parmi(t.status, ["invite", "actif", "retire"]),
  ],
);

export const ROLES_EQUIPE = ["administration", "relecture", "support", "finance"] as const;
export const staffRoles = pgTable(
  "staff_roles",
  {
    id: identifiant(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: choix("role", ROLES_EQUIPE).notNull(),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    revokedAt: moment("revoked_at"),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.userId, t.grantedBy), uniqueIndex("staff_roles_uq").on(t.userId, t.role), parmi(t.role, ROLES_EQUIPE)],
);

export const GENRES_INVITATION = ["enseignant", "direction", "parent", "equipe"] as const;
export const invitations = pgTable(
  "invitations",
  {
    id: identifiant(),
    kind: choix("kind", GENRES_INVITATION).notNull(),
    email: text("email").notNull(),
    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").references(() => students.id, { onDelete: "cascade" }),
    staffRole: choix("staff_role", ROLES_EQUIPE),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    tokenHash: text("token_hash").notNull().unique(),
    status: choix("status", ["envoyee", "acceptee", "refusee", "annulee"]).notNull().default("envoyee"),
    expiresAt: moment("expires_at").notNull(),
    lastSentAt: moment("last_sent_at"),
    answeredAt: moment("answered_at"),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.schoolId, t.studentId, t.invitedBy),
    index("invitations_email_idx").on(t.email),
    parmi(t.kind, GENRES_INVITATION),
    parmi(t.status, ["envoyee", "acceptee", "refusee", "annulee"]),
    regle(
      "invitations_cible_ck",
      sql`case ${t.kind} when 'parent' then ${t.studentId} is not null when 'equipe' then ${t.staffRole} is not null else ${t.schoolId} is not null end`,
    ),
  ],
);

/** Réglages d'un adulte : avis par courriel, blocs de l'accueil. */
export const userSettings = pgTable("user_settings", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  /** Ex. { "message": true, "jeu_ia": true, "resume_lundi": false } */
  emailPreferences: jsonb("email_preferences").$type<Record<string, boolean>>().notNull().default({}),
  /** Ex. { "a_voir": true, "planification": false } */
  homeBlocks: jsonb("home_blocks").$type<Record<string, boolean>>().notNull().default({}),
  updatedAt: majLe(),
});

/** Applications reliées par l'enseignant (Google Drive, Canva). Jetons chiffrés par l'application. */
export const integrations = pgTable(
  "integrations",
  {
    id: identifiant(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    provider: choix("provider", ["google_drive", "google_classroom", "canva"]).notNull(),
    tokenEncrypted: text("token_encrypted"),
    connectedAt: moment("connected_at").notNull().defaultNow(),
  },
  (t) => [...indexe(t.userId), uniqueIndex("integrations_uq").on(t.userId, t.provider), parmi(t.provider, ["google_drive", "google_classroom", "canva"])],
);
