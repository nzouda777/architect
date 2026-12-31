import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, smallint, text, uniqueIndex, uuid, unique, type AnyPgColumn } from "drizzle-orm/pg-core";
import { annee, anneeValide, choix, creeLe, identifiant, indexe, longueur, majLe, MATIERES, moment, parmi, regle } from "./outils";
import { users } from "./identite";
import { classes, students } from "./ecole";
import { assignments } from "./travail";

/** Notions suivies : vocabulaire, fractions… Table de référence. */
export const skills = pgTable("skills", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  subject: choix("subject", MATIERES).notNull(),
  position: smallint("position").notNull(),
});

export const courses = pgTable(
  "courses",
  {
    id: identifiant(),
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    subject: choix("subject", MATIERES).notNull(),
    grade: annee(),
    status: choix("status", ["brouillon", "analyse", "pret", "echec"]).notNull().default("brouillon"),
    deletedAt: moment("deleted_at"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.ownerId),
    longueur(t.title, 160),
    anneeValide(t.grade),
    parmi(t.subject, MATIERES),
    parmi(t.status, ["brouillon", "analyse", "pret", "echec"]),
  ],
);

export const TYPES_FICHIER = ["pdf", "docx", "pptx", "jpg", "png"] as const;
export const courseFiles = pgTable(
  "course_files",
  {
    id: identifiant(),
    courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
    /** Nom aléatoire dans le stockage privé. */
    storageKey: text("storage_key").notNull().unique(),
    kind: choix("kind", TYPES_FICHIER).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.courseId), parmi(t.kind, TYPES_FICHIER), regle("course_files_size_ck", sql`${t.sizeBytes} between 1 and 20971520`)],
);

export const courseSentences = pgTable(
  "course_sentences",
  {
    id: identifiant(),
    courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    body: text("body").notNull(),
  },
  (t) => [...indexe(t.courseId), uniqueIndex("course_sentences_uq").on(t.courseId, t.position), longueur(t.body, 2000)],
);

export const lessons = pgTable(
  "lessons",
  {
    id: identifiant(),
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "cascade" }),
    /** Vide : leçon d'Architect, visible de tous. */
    classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    subject: choix("subject", MATIERES).notNull(),
    grade: annee(),
    minutes: smallint("minutes"),
    /** Une entrée par page, chaque page est une liste de phrases. */
    pages: jsonb("pages").$type<string[][]>().notNull().default([]),
    /** Aide-mémoire montré avant de jouer. */
    summary: text("summary"),
    /** Matériel à prévoir (Ressource). */
    materials: text("materials"),
    sequenceTitle: text("sequence_title"),
    status: choix("status", ["brouillon", "programmee", "visible", "terminee"]).notNull().default("brouillon"),
    visibleAt: moment("visible_at"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.ownerId, t.classId, t.courseId),
    longueur(t.title, 160),
    anneeValide(t.grade),
    parmi(t.subject, MATIERES),
    parmi(t.status, ["brouillon", "programmee", "visible", "terminee"]),
  ],
);

/** Les treize jeux de l'élève, dont douze modèles utilisables par l'IA. Table de référence. */
export const gameTemplates = pgTable(
  "game_templates",
  {
    slug: text("slug").primaryKey(),
    /** « Trouver le mot » pour l'adulte, « Forêt des mots » pour l'élève. */
    name: text("name").notNull(),
    islandName: text("island_name").notNull(),
    subjectsLabel: text("subjects_label").notNull(),
    archipelago: smallint("archipelago").notNull(),
    position: smallint("position").notNull(),
    /** Ce que l'IA cherche dans un cours, et ses bornes. Vide : pas proposé à l'IA. */
    aiNeed: text("ai_need"),
    aiLimits: text("ai_limits"),
    status: choix("status", ["actif", "desactive"]).notNull().default("actif"),
    offeredToTeachers: boolean("offered_to_teachers").notNull().default(true),
    /** Modèle réservé à une année scolaire. Vide : toutes. */
    onlyGrade: annee("only_grade"),
    updatedAt: majLe(),
  },
  (t) => [parmi(t.status, ["actif", "desactive"]), anneeValide(t.onlyGrade)],
);

export const gameTemplateVersions = pgTable(
  "game_template_versions",
  {
    id: identifiant(),
    templateSlug: text("template_slug").notNull().references(() => gameTemplates.slug, { onDelete: "restrict" }),
    version: integer("version").notNull(),
    status: choix("status", ["brouillon", "en_service", "retiree"]).notNull().default("brouillon"),
    /** Longueur des mots, nombre de mots, diagonales, indice, lecture à voix haute… */
    settings: jsonb("settings").$type<Record<string, string | number | boolean>>().notNull().default({}),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    publishedAt: moment("published_at"),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.templateSlug, t.createdBy),
    uniqueIndex("game_template_versions_uq").on(t.templateSlug, t.version),
    uniqueIndex("game_template_versions_en_service_uq").on(t.templateSlug).where(sql`${t.status} = 'en_service'`),
    parmi(t.status, ["brouillon", "en_service", "retiree"]),
  ],
);

export const games = pgTable(
  "games",
  {
    id: identifiant(),
    /** Vide : jeu d'Architect, ouvert à tous. */
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "cascade" }),
    templateSlug: text("template_slug").notNull().references(() => gameTemplates.slug, { onDelete: "restrict" }),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    subject: choix("subject", MATIERES).notNull(),
    grade: annee(),
    skillSlug: text("skill_slug").references(() => skills.slug, { onDelete: "restrict" }),
    minutes: smallint("minutes"),
    origin: choix("origin", ["ia", "manuel", "import"]).notNull().default("manuel"),
    status: choix("status", ["brouillon", "a_relire", "pret", "retire"]).notNull().default("brouillon"),
    deletedAt: moment("deleted_at"),
    /** Recherche sans accents, tenue par la base. */
    searchText: text("search_text").generatedAlwaysAs(sql`app.sans_accents(title)`),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.ownerId, t.templateSlug, t.courseId, t.skillSlug),
    longueur(t.title, 160),
    anneeValide(t.grade),
    parmi(t.subject, MATIERES),
    parmi(t.origin, ["ia", "manuel", "import"]),
    parmi(t.status, ["brouillon", "a_relire", "pret", "retire"]),
  ],
);

export const gameVersions = pgTable(
  "game_versions",
  {
    id: identifiant(),
    gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    templateVersionId: uuid("template_version_id").references(() => gameTemplateVersions.id, { onDelete: "restrict" }),
    /** Contenu commun au jeu (étals, grille, règle), selon le schéma Zod du modèle. */
    content: jsonb("content").$type<Record<string, unknown>>().notNull().default({}),
    /** Aucune partie d'élève sans validation humaine. */
    validatedBy: uuid("validated_by").references(() => users.id, { onDelete: "set null" }),
    validatedAt: moment("validated_at"),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.gameId, t.templateVersionId, t.validatedBy),
    uniqueIndex("game_versions_uq").on(t.gameId, t.version),
    unique("game_versions_id_game_uq").on(t.id, t.gameId),
  ],
);

export const gameItems = pgTable(
  "game_items",
  {
    id: identifiant(),
    gameVersionId: uuid("game_version_id").notNull().references(() => gameVersions.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    /** Énoncé et réponse. La réponse ne part jamais au navigateur pendant un tournoi. */
    prompt: text("prompt").notNull(),
    answer: jsonb("answer").$type<unknown>().notNull(),
    choices: jsonb("choices").$type<string[]>(),
    explanation: text("explanation"),
    /** Idée pour l'enseignant quand la question est ratée. */
    teacherTip: text("teacher_tip"),
    sentenceId: uuid("sentence_id").references(() => courseSentences.id, { onDelete: "set null" }),
    /** Copie mot pour mot : la source reste lisible si le cours est retiré. */
    sourceText: text("source_text"),
    byAi: boolean("by_ai").notNull().default(false),
    validatedAt: moment("validated_at"),
  },
  (t) => [
    ...indexe(t.gameVersionId, t.sentenceId),
    uniqueIndex("game_items_uq").on(t.gameVersionId, t.position),
    regle("game_items_source_ck", sql`not ${t.byAi} or ${t.sourceText} is not null`),
  ],
);

export const libraryItems = pgTable(
  "library_items",
  {
    id: identifiant(),
    gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    sharedBy: uuid("shared_by").references(() => users.id, { onDelete: "set null" }),
    /** « Julie B. », « Anonyme » ou « l'équipe Architect ». Jamais le nom complet. */
    authorLabel: text("author_label").notNull(),
    purpose: text("purpose"),
    subjectLabel: text("subject_label").notNull(),
    toCheck: choix("to_check", ["exactitude", "orthographe", "droit_images", "niveau"]),
    status: choix("status", ["en_attente", "publie", "correction", "refuse", "retire"]).notNull().default("en_attente"),
    submittedAt: moment("submitted_at").notNull().defaultNow(),
    publishedAt: moment("published_at"),
  },
  (t) => [
    uniqueIndex("library_items_game_uq").on(t.gameId),
    ...indexe(t.sharedBy),
    index("library_items_statut_idx").on(t.status, t.submittedAt),
    parmi(t.status, ["en_attente", "publie", "correction", "refuse", "retire"]),
    parmi(t.toCheck, ["exactitude", "orthographe", "droit_images", "niveau"]),
  ],
);

export const reviews = pgTable(
  "reviews",
  {
    id: identifiant(),
    libraryItemId: uuid("library_item_id").notNull().references(() => libraryItems.id, { onDelete: "cascade" }),
    reviewerId: uuid("reviewer_id").references(() => users.id, { onDelete: "set null" }),
    decision: choix("decision", ["publie", "correction", "refuse"]).notNull(),
    /** Faits exacts, niveau, droits, aucun nom d'élève. */
    checklist: jsonb("checklist").$type<Record<string, boolean>>().notNull(),
    /** Avis par ligne : { "3": "Trop vague" } */
    itemNotes: jsonb("item_notes").$type<Record<string, string>>().notNull().default({}),
    comment: text("comment"),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.libraryItemId, t.reviewerId), parmi(t.decision, ["publie", "correction", "refuse"])],
);

/** Une fiche exportée. Compte aussi le quota gratuit d'exports. */
export const exports_ = pgTable(
  "exports",
  {
    id: identifiant(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    gameId: uuid("game_id").references(() => games.id, { onDelete: "set null" }),
    /** Résultats d'un défi, bilan d'un élève, cartes d'une leçon. Un export d'élève part avec l'élève : son fichier s'efface avant. */
    assignmentId: uuid("assignment_id").references((): AnyPgColumn => assignments.id, { onDelete: "set null" }),
    studentId: uuid("student_id").references(() => students.id, { onDelete: "cascade" }),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
    kind: choix("kind", ["fiche", "cartes", "diplomes", "cartons", "tableau", "cartes_memoire", "agenda", "resultats", "bilan"]).notNull(),
    format: choix("format", ["docx", "pptx", "pdf", "google_docs", "canva", "csv", "xlsx"]).notNull(),
    options: jsonb("options").$type<Record<string, boolean>>().notNull().default({}),
    fileName: text("file_name").notNull(),
    pages: smallint("pages"),
    storageKey: text("storage_key"),
    status: choix("status", ["en_cours", "pret", "echec"]).notNull().default("en_cours"),
    expiresAt: moment("expires_at"),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.gameId, t.assignmentId, t.studentId, t.lessonId),
    index("exports_user_idx").on(t.userId, t.createdAt),
    parmi(t.kind, ["fiche", "cartes", "diplomes", "cartons", "tableau", "cartes_memoire", "agenda", "resultats", "bilan"]),
    parmi(t.format, ["docx", "pptx", "pdf", "google_docs", "canva", "csv", "xlsx"]),
    parmi(t.status, ["en_cours", "pret", "echec"]),
  ],
);
