import { sql } from "drizzle-orm";
import { boolean, foreignKey, index, integer, jsonb, pgTable, smallint, text, time, date, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { annee, anneeValide, choix, creeLe, identifiant, indexe, longueur, majLe, moment, parmi, PROVINCES, regle } from "./outils";
import { users } from "./identite";

export const schools = pgTable(
  "schools",
  {
    id: identifiant(),
    name: text("name").notNull(),
    province: choix("province", PROVINCES).notNull(),
    billingAddress: text("billing_address"),
    billingEmail: text("billing_email"),
    schoolYear: choix("school_year", ["aout_juin", "septembre_juin"]).notNull().default("aout_juin"),
    /** Code qu'un enseignant saisit pour rejoindre l'école (PrfAbonnement). Vide : fermé. */
    joinCode: text("join_code").unique(),
    status: choix("status", ["prospect", "active", "fermee"]).notNull().default("prospect"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    longueur(t.name, 160),
    parmi(t.province, PROVINCES),
    parmi(t.schoolYear, ["aout_juin", "septembre_juin"]),
    regle("schools_join_code_ck", sql`${t.joinCode} ~ '^[A-Z0-9]{4,8}(-[A-Z0-9]{4,8}){1,3}$'`),
    parmi(t.status, ["prospect", "active", "fermee"]),
  ],
);

export const schoolDomains = pgTable(
  "school_domains",
  {
    id: identifiant(),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    domain: text("domain").notNull().unique(),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.schoolId), regle("school_domains_domain_ck", sql`${t.domain} = lower(${t.domain})`)],
);

/** Suivi d'une école par l'équipe (AdmEcole) : appel noté, évaluation signée, licence prolongée. On ajoute, on ne modifie pas. */
export const schoolFollowups = pgTable(
  "school_followups",
  {
    id: identifiant(),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    kind: choix("kind", ["appel", "evaluation_vie_privee", "prolongation", "note"]).notNull(),
    body: text("body"),
    happenedOn: date("happened_on").notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: creeLe(),
  },
  (t) => [index("school_followups_school_id_idx").on(t.schoolId, t.happenedOn), ...indexe(t.createdBy), parmi(t.kind, ["appel", "evaluation_vie_privee", "prolongation", "note"]), longueur(t.body, 2000)],
);

export const classes = pgTable(
  "classes",
  {
    id: identifiant(),
    /** Vide : enseignant sans licence d'école. */
    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    /** Vide : classe mixte. */
    grade: annee(),
    subjects: text("subjects").array().notNull().default(sql`'{}'::text[]`),
    program: choix("program", ["QC", "ON", "NB", "autre"]).notNull().default("QC"),
    schoolYear: text("school_year").notNull(),
    /** « 4e A » ou un petit groupe comme « Soutien lecture ». */
    kind: choix("kind", ["classe", "soutien"]).notNull().default("classe"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    /** L'enseignant ferme le classement de sa classe, pour tous et tout de suite. */
    rankingClosed: boolean("ranking_closed").notNull().default(false),
    archivedAt: moment("archived_at"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.schoolId, t.createdBy),
    longueur(t.name, 60),
    anneeValide(t.grade),
    parmi(t.program, ["QC", "ON", "NB", "autre"]),
    parmi(t.kind, ["classe", "soutien"]),
    regle("classes_school_year_ck", sql`${t.schoolYear} ~ '^\\d{4}-\\d{4}$'`),
  ],
);

export const classTeachers = pgTable(
  "class_teachers",
  {
    id: identifiant(),
    classId: uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.classId, t.userId), uniqueIndex("class_teachers_uq").on(t.classId, t.userId)],
);

/** Code imprimé sur les cartes : il doit rester lisible par l'enseignant. Ce n'est pas un secret d'élève. */
export const classCodes = pgTable(
  "class_codes",
  {
    id: identifiant(),
    classId: uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    code: text("code").notNull().unique(),
    expiresAt: moment("expires_at").notNull(),
    revokedAt: moment("revoked_at"),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.classId),
    uniqueIndex("class_codes_actif_uq").on(t.classId).where(sql`${t.revokedAt} is null`),
    // Deux chiffres : code de démonstration. Quatre : codes réels.
    regle("class_codes_code_ck", sql`${t.code} ~ '^[A-Z]{3,12}-(\\d{4}|28)$'`),
  ],
);

export const ORIGINES_ELEVE = ["classe", "famille", "import"] as const;
/** Prénom, initiale, année scolaire. Rien d'autre sur l'enfant : ni nom, ni naissance, ni photo, ni courriel. */
export const students = pgTable(
  "students",
  {
    id: identifiant(),
    firstName: text("first_name").notNull(),
    /** « K. », ou « Pe. » si deux élèves se ressemblent. */
    lastInitial: text("last_initial").notNull().default(""),
    grade: annee().notNull(),
    schoolId: uuid("school_id").references(() => schools.id, { onDelete: "set null" }),
    /** Nom de jeu choisi dans une liste, seul nom vu par les autres. */
    pseudo: text("pseudo"),
    /** Ex. { "style": 1, "casque": "jaune" } */
    avatar: jsonb("avatar").$type<{ style: number; casque: string }>(),
    origin: choix("origin", ORIGINES_ELEVE).notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    lastActiveAt: moment("last_active_at"),
    eraseBy: moment("erase_by"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.schoolId, t.createdBy, t.lastActiveAt),
    index("students_erase_by_idx").on(t.eraseBy).where(sql`${t.eraseBy} is not null`),
    longueur(t.firstName, 40),
    regle("students_last_initial_ck", sql`char_length(${t.lastInitial}) <= 4`),
    regle("students_grade_ck", sql`${t.grade} between 1 and 6`),
    parmi(t.origin, ORIGINES_ELEVE),
  ],
);

export const studentCredentials = pgTable(
  "student_credentials",
  {
    studentId: uuid("student_id").primaryKey().references(() => students.id, { onDelete: "cascade" }),
    /** HMAC(élève + image). Jamais le numéro de l'image. */
    imageHash: text("image_hash"),
    /** Empreinte du jeton long de la carte. Réimprimer la remplace. */
    cardHash: text("card_hash").unique(),
    cardIssuedAt: moment("card_issued_at"),
    failedImageCount: smallint("failed_image_count").notNull().default(0),
    /** Trois erreurs : l'image est fermée jusqu'à la carte ou l'accord de l'enseignant. */
    imageLockedAt: moment("image_locked_at"),
    updatedAt: majLe(),
  },
  (t) => [regle("student_credentials_failed_ck", sql`${t.failedImageCount} between 0 and 3`)],
);

export const studentSessions = pgTable(
  "student_sessions",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    method: choix("method", ["image", "carte", "parent"]).notNull(),
    expiresAt: moment("expires_at").notNull(),
    lastSeenAt: moment("last_seen_at").notNull().defaultNow(),
    revokedAt: moment("revoked_at"),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.studentId, t.expiresAt),
    parmi(t.method, ["image", "carte", "parent"]),
    regle("student_sessions_duree_ck", sql`${t.expiresAt} <= ${t.createdAt} + interval '12 hours'`),
  ],
);

export const studentSettings = pgTable(
  "student_settings",
  {
    studentId: uuid("student_id").primaryKey().references(() => students.id, { onDelete: "cascade" }),
    readAloud: boolean("read_aloud").notNull().default(false),
    easyLetters: boolean("easy_letters").notNull().default(false),
    highContrast: boolean("high_contrast").notNull().default(false),
    lessMotion: boolean("less_motion").notNull().default(false),
    extraTime: boolean("extra_time").notNull().default(false),
    sounds: boolean("sounds").notNull().default(true),
    textSize: choix("text_size", ["normale", "grande", "tres_grande"]).notNull().default("normale"),
    /** L'élève choisit de se comparer à sa classe. Fermé au départ. Lui seul le change : la base refuse un adulte. */
    classRanking: boolean("class_ranking").notNull().default(false),
    updatedAt: majLe(),
  },
  (t) => [parmi(t.textSize, ["normale", "grande", "tres_grande"])],
);

export const enrollments = pgTable(
  "enrollments",
  {
    id: identifiant(),
    classId: uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    leftAt: moment("left_at"),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.classId, t.studentId), unique("enrollments_uq").on(t.classId, t.studentId)],
);

/** Petits groupes d'une classe : « À renforcer ». */
export const classGroups = pgTable(
  "class_groups",
  {
    id: identifiant(),
    classId: uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.classId), uniqueIndex("class_groups_nom_uq").on(t.classId, t.name), unique("class_groups_id_class_uq").on(t.id, t.classId), longueur(t.name, 60)],
);

export const classGroupMembers = pgTable(
  "class_group_members",
  {
    id: identifiant(),
    groupId: uuid("group_id").notNull(),
    classId: uuid("class_id").notNull(),
    studentId: uuid("student_id").notNull(),
  },
  (t) => [
    uniqueIndex("class_group_members_uq").on(t.groupId, t.studentId),
    index("class_group_members_groupe_idx").on(t.groupId, t.classId),
    index("class_group_members_inscription_idx").on(t.classId, t.studentId),
    foreignKey({ columns: [t.groupId, t.classId], foreignColumns: [classGroups.id, classGroups.classId], name: "class_group_members_groupe_fk" }).onDelete("cascade"),
    // Un membre du groupe est forcément inscrit dans la classe.
    foreignKey({ columns: [t.classId, t.studentId], foreignColumns: [enrollments.classId, enrollments.studentId], name: "class_group_members_inscription_fk" }).onDelete("cascade"),
  ],
);

/** Note privée : lue et écrite par son auteur, personne d'autre, pas même l'équipe. */
export const teacherNotes = pgTable(
  "teacher_notes",
  {
    id: identifiant(),
    authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    updatedAt: majLe(),
  },
  (t) => [...indexe(t.authorId, t.studentId), uniqueIndex("teacher_notes_uq").on(t.authorId, t.studentId), longueur(t.body, 2000, 0)],
);

export const guardianships = pgTable(
  "guardianships",
  {
    id: identifiant(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    /** « Mère », « Père », « Tuteur ». */
    relation: choix("relation", ["mere", "pere", "tuteur"]),
    isPrimary: boolean("is_primary").notNull().default(true),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.userId, t.studentId),
    uniqueIndex("guardianships_uq").on(t.userId, t.studentId),
    uniqueIndex("guardianships_principal_uq").on(t.studentId).where(sql`${t.isPrimary}`),
    parmi(t.relation, ["mere", "pere", "tuteur"]),
  ],
);

/** Une ligne par élève. Vide : aucune limite. */
export const playLimits = pgTable(
  "play_limits",
  {
    studentId: uuid("student_id").primaryKey().references(() => students.id, { onDelete: "cascade" }),
    schoolDayMinutes: smallint("school_day_minutes"),
    weekendMinutes: smallint("weekend_minutes"),
    notBefore: time("not_before"),
    notAfter: time("not_after"),
    /** « Ajouter 10 minutes », pour ce jour seulement. */
    bonusOn: date("bonus_on", { mode: "string" }),
    bonusMinutes: smallint("bonus_minutes").notNull().default(0),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.updatedBy),
    regle("play_limits_minutes_ck", sql`${t.schoolDayMinutes} between 5 and 240 and ${t.weekendMinutes} between 5 and 480 and ${t.bonusMinutes} between 0 and 60`),
    regle("play_limits_heures_ck", sql`${t.notBefore} < ${t.notAfter}`),
  ],
);

// --- Accords ---------------------------------------------------------------

export const PORTEES_ACCORD = ["compte", "tournois", "partage"] as const;

export const consentVersions = pgTable(
  "consent_versions",
  {
    id: identifiant(),
    version: integer("version").notNull().unique(),
    /** Texte exact montré pour chaque portée. */
    texts: jsonb("texts").$type<Record<(typeof PORTEES_ACCORD)[number], string>>().notNull(),
    publishedAt: moment("published_at").notNull(),
    createdAt: creeLe(),
  },
  () => [],
);

/** Demande envoyée au parent. Le courriel sert à l'envoi, puis s'efface avec la réponse. */
export const consentRequests = pgTable(
  "consent_requests",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "set null" }),
    versionId: uuid("version_id").notNull().references(() => consentVersions.id, { onDelete: "restrict" }),
    requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
    parentEmail: text("parent_email"),
    tokenHash: text("token_hash").notNull().unique(),
    status: choix("status", ["envoyee", "acceptee", "refusee", "annulee"]).notNull().default("envoyee"),
    sentAt: moment("sent_at").notNull().defaultNow(),
    lastReminderAt: moment("last_reminder_at"),
    answeredAt: moment("answered_at"),
    expiresAt: moment("expires_at").notNull(),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.studentId, t.classId, t.versionId, t.requestedBy),
    uniqueIndex("consent_requests_ouverte_uq").on(t.studentId).where(sql`${t.status} = 'envoyee'`),
    index("consent_requests_statut_idx").on(t.status, t.sentAt),
    parmi(t.status, ["envoyee", "acceptee", "refusee", "annulee"]),
  ],
);

/** On ajoute, on ne modifie jamais. La dernière ligne d'une portée dit l'état actuel. */
export const consents = pgTable(
  "consents",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    versionId: uuid("version_id").notNull().references(() => consentVersions.id, { onDelete: "restrict" }),
    requestId: uuid("request_id").references(() => consentRequests.id),
    scope: choix("scope", PORTEES_ACCORD).notNull(),
    granted: boolean("granted").notNull(),
    signerName: text("signer_name").notNull(),
    /** Sans clé étrangère : la preuve reste si le compte du parent est effacé. */
    signerUserId: uuid("signer_user_id"),
    signedAt: moment("signed_at").notNull().defaultNow(),
  },
  (t) => [
    ...indexe(t.versionId, t.requestId),
    index("consents_dernier_idx").on(t.studentId, t.scope, t.signedAt),
    parmi(t.scope, PORTEES_ACCORD),
    longueur(t.signerName, 120),
  ],
);

// --- Import d'une école ------------------------------------------------------

export const imports = pgTable(
  "imports",
  {
    id: identifiant(),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    fileName: text("file_name").notNull(),
    status: choix("status", ["a_verifier", "importe", "annule"]).notNull().default("a_verifier"),
    importedAt: moment("imported_at"),
    /** Les lignes lues sont effacées à cette date, importées ou non. */
    eraseAt: moment("erase_at").notNull(),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.schoolId, t.createdBy, t.eraseAt), parmi(t.status, ["a_verifier", "importe", "annule"])],
);

export const PROBLEMES_IMPORT = ["classe_inconnue", "doublon", "prenom_manquant", "enseignant_inconnu", "eleve_connu"] as const;
export const importRows = pgTable(
  "import_rows",
  {
    id: identifiant(),
    importId: uuid("import_id").notNull().references(() => imports.id, { onDelete: "cascade" }),
    lineNumber: integer("line_number").notNull(),
    firstName: text("first_name").notNull(),
    lastInitial: text("last_initial").notNull(),
    className: text("class_name").notNull(),
    teacherName: text("teacher_name"),
    problem: choix("problem", PROBLEMES_IMPORT),
    correction: jsonb("correction").$type<{ classe?: string; initiale?: string; prenom?: string; /** « nouveau », la classe actuelle de l'élève reconnu, ou « aucune ». */ connu?: string }>(),
  },
  (t) => [
    ...indexe(t.importId),
    uniqueIndex("import_rows_uq").on(t.importId, t.lineNumber),
    parmi(t.problem, PROBLEMES_IMPORT),
  ],
);
