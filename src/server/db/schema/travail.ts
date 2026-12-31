import { sql } from "drizzle-orm";
import { boolean, date, foreignKey, index, integer, jsonb, pgTable, primaryKey, smallint, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { choix, creeLe, identifiant, indexe, longueur, majLe, moment, parmi, regle } from "./outils";
import { users } from "./identite";
import { classes, classGroups, enrollments, students } from "./ecole";
import { games, gameItems, gameVersions, lessons, skills } from "./contenu";
import { tournaments } from "./jeu";

export const assignments = pgTable(
  "assignments",
  {
    id: identifiant(),
    classId: uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    kind: choix("kind", ["defi", "quiz", "texte"]).notNull().default("defi"),
    title: text("title").notNull(),
    instructions: text("instructions"),
    gameId: uuid("game_id").references(() => games.id, { onDelete: "restrict" }),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
    groupId: uuid("group_id").references(() => classGroups.id, { onDelete: "set null" }),
    audience: choix("audience", ["classe", "groupe", "eleves"]).notNull().default("classe"),
    status: choix("status", ["brouillon", "programme", "ouvert", "termine"]).notNull().default("brouillon"),
    opensAt: moment("opens_at"),
    dueAt: moment("due_at"),
    maxAttempts: smallint("max_attempts"),
    /** « La même pour tous » ou « Adaptée à chaque élève » (StudioIA). */
    difficulty: choix("difficulty", ["meme", "adaptee"]).notNull().default("meme"),
    showLessonFirst: boolean("show_lesson_first").notNull().default(true),
    remindDayBefore: boolean("remind_day_before").notNull().default(false),
    /** Rempli : l'activité fait partie d'une séquence et s'affiche dans la classe, pas dans la liste des défis. */
    sequenceTitle: text("sequence_title"),
    deletedAt: moment("deleted_at"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.createdBy, t.gameId, t.lessonId, t.groupId),
    index("assignments_class_id_idx").on(t.classId, t.status, t.dueAt),
    unique("assignments_id_class_uq").on(t.id, t.classId),
    longueur(t.title, 160),
    parmi(t.kind, ["defi", "quiz", "texte"]),
    parmi(t.difficulty, ["meme", "adaptee"]),
    parmi(t.audience, ["classe", "groupe", "eleves"]),
    parmi(t.status, ["brouillon", "programme", "ouvert", "termine"]),
    regle("assignments_dates_ck", sql`${t.opensAt} < ${t.dueAt}`),
    regle("assignments_jeu_ck", sql`${t.kind} = 'texte' or ${t.gameId} is not null`),
    regle("assignments_max_attempts_ck", sql`${t.maxAttempts} between 1 and 10`),
  ],
);

/** Une ligne par élève visé. C'est elle qui dit « 19 sur 28 ». */
export const assignmentTargets = pgTable(
  "assignment_targets",
  {
    id: identifiant(),
    assignmentId: uuid("assignment_id").notNull(),
    classId: uuid("class_id").notNull(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    completedAt: moment("completed_at"),
    bestPoints: smallint("best_points"),
    maxPoints: smallint("max_points"),
    remindedAt: moment("reminded_at"),
    createdAt: creeLe(),
  },
  (t) => [
    index("assignment_targets_defi_idx").on(t.assignmentId, t.classId),
    ...indexe(t.studentId, t.classId),
    uniqueIndex("assignment_targets_uq").on(t.assignmentId, t.studentId),
    foreignKey({ columns: [t.assignmentId, t.classId], foreignColumns: [assignments.id, assignments.classId], name: "assignment_targets_defi_fk" }).onDelete("cascade"),
    regle("assignment_targets_points_ck", sql`${t.bestPoints} between 0 and ${t.maxPoints}`),
  ],
);

export const lessonReads = pgTable(
  "lesson_reads",
  {
    id: identifiant(),
    lessonId: uuid("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    readAt: moment("read_at").notNull().defaultNow(),
  },
  (t) => [...indexe(t.lessonId, t.studentId), uniqueIndex("lesson_reads_uq").on(t.lessonId, t.studentId)],
);

/** Une leçon ouverte, pas encore finie. Sert à compter les minutes sans croire le navigateur. Écrite par `app.ouvrir_lecon()`, effacée par `app.finir_lecon()`. */
export const lessonOpenings = pgTable(
  "lesson_openings",
  {
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    lessonId: uuid("lesson_id").notNull().references(() => lessons.id, { onDelete: "cascade" }),
    openedAt: moment("opened_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.studentId, t.lessonId] }), ...indexe(t.lessonId)],
);

export const teams = pgTable(
  "teams",
  {
    id: identifiant(),
    classId: uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    gameId: uuid("game_id").references(() => games.id, { onDelete: "set null" }),
    assignmentId: uuid("assignment_id").references(() => assignments.id, { onDelete: "set null" }),
    status: choix("status", ["attente", "en_jeu", "terminee"]).notNull().default("attente"),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.classId, t.gameId, t.assignmentId),
    unique("teams_id_class_uq").on(t.id, t.classId),
    parmi(t.status, ["attente", "en_jeu", "terminee"]),
  ],
);

export const teamMembers = pgTable(
  "team_members",
  {
    id: identifiant(),
    teamId: uuid("team_id").notNull(),
    classId: uuid("class_id").notNull(),
    studentId: uuid("student_id").notNull(),
    readyAt: moment("ready_at"),
    /** L'indice que cet élève est seul à voir. */
    clue: text("clue"),
  },
  (t) => [
    unique("team_members_uq").on(t.teamId, t.studentId),
    index("team_members_equipe_idx").on(t.teamId, t.classId),
    index("team_members_inscription_idx").on(t.classId, t.studentId),
    ...indexe(t.studentId),
    foreignKey({ columns: [t.teamId, t.classId], foreignColumns: [teams.id, teams.classId], name: "team_members_equipe_fk" }).onDelete("cascade"),
    foreignKey({ columns: [t.classId, t.studentId], foreignColumns: [enrollments.classId, enrollments.studentId], name: "team_members_inscription_fk" }).onDelete("cascade"),
  ],
);

/** Phrases prêtes. Aucun texte libre entre élèves : `team_messages` n'a pas de colonne de texte. */
export const teamPhrases = pgTable("team_phrases", {
  slug: text("slug").primaryKey(),
  body: text("body").notNull(),
  position: smallint("position").notNull(),
  active: boolean("active").notNull().default(true),
});

export const teamMessages = pgTable(
  "team_messages",
  {
    id: identifiant(),
    teamId: uuid("team_id").notNull(),
    studentId: uuid("student_id").notNull(),
    phraseSlug: text("phrase_slug").notNull().references(() => teamPhrases.slug, { onDelete: "restrict" }),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.phraseSlug),
    index("team_messages_equipe_idx").on(t.teamId, t.studentId),
    foreignKey({ columns: [t.teamId, t.studentId], foreignColumns: [teamMembers.teamId, teamMembers.studentId], name: "team_messages_membre_fk" }).onDelete("cascade"),
  ],
);

export const CONTEXTES = ["classe", "maison", "tournoi"] as const;
/** Une partie. L'identifiant vient de l'appareil : renvoyer deux fois une partie hors ligne n'en crée qu'une. */
export const attempts = pgTable(
  "attempts",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    gameId: uuid("game_id").notNull(),
    gameVersionId: uuid("game_version_id").notNull(),
    context: choix("context", CONTEXTES).notNull(),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "set null" }),
    assignmentId: uuid("assignment_id").references(() => assignments.id, { onDelete: "set null" }),
    tournamentId: uuid("tournament_id").references(() => tournaments.id, { onDelete: "restrict" }),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "set null" }),
    mode: choix("mode", ["seul", "equipe", "tableau"]).notNull().default("seul"),
    status: choix("status", ["en_cours", "terminee", "abandonnee"]).notNull().default("en_cours"),
    offline: boolean("offline").notNull().default(false),
    startedAt: moment("started_at").notNull().defaultNow(),
    finishedAt: moment("finished_at"),
    durationSeconds: integer("duration_seconds"),
    points: smallint("points").notNull().default(0),
    maxPoints: smallint("max_points").notNull(),
    /** Réponses justes du premier coup : c'est la réussite montrée à l'enseignant. */
    firstTryCorrect: smallint("first_try_correct").notNull().default(0),
    itemCount: smallint("item_count").notNull(),
    /** Un score étrange attend une personne, il n'est jamais annulé tout seul. */
    checkStatus: choix("check_status", ["ok", "a_verifier", "valide", "refuse"]).notNull().default("ok"),
    checkReason: text("check_reason"),
    /** Partie d'équipe finie avec au moins un indice ouvert pour les autres. Écrit par la base à la fin : `team_members.clue` s'efface à la partie suivante. */
    clueShared: boolean("clue_shared").notNull().default(false),
    createdAt: creeLe(),
  },
  (t) => [
    index("attempts_eleve_idx").on(t.studentId, t.startedAt),
    index("attempts_class_id_idx").on(t.classId, t.startedAt).where(sql`${t.classId} is not null`),
    index("attempts_assignment_id_idx").on(t.assignmentId, t.studentId).where(sql`${t.assignmentId} is not null`),
    index("attempts_tournoi_idx").on(t.tournamentId, t.studentId, t.finishedAt).where(sql`${t.tournamentId} is not null`),
    index("attempts_team_id_idx").on(t.teamId).where(sql`${t.teamId} is not null`),
    index("attempts_a_verifier_idx").on(t.createdAt).where(sql`${t.checkStatus} = 'a_verifier'`),
    index("attempts_version_idx").on(t.gameVersionId, t.gameId),
    index("attempts_game_id_idx").on(t.gameId),
    foreignKey({ columns: [t.gameVersionId, t.gameId], foreignColumns: [gameVersions.id, gameVersions.gameId], name: "attempts_version_fk" }).onDelete("restrict"),
    parmi(t.context, CONTEXTES),
    parmi(t.mode, ["seul", "equipe", "tableau"]),
    parmi(t.status, ["en_cours", "terminee", "abandonnee"]),
    parmi(t.checkStatus, ["ok", "a_verifier", "valide", "refuse"]),
    // Une partie à la maison ne porte jamais de classe : l'enseignant ne peut pas la voir.
    regle("attempts_contexte_ck", sql`(${t.context} = 'maison' and ${t.classId} is null and ${t.assignmentId} is null and ${t.tournamentId} is null) or ${t.context} = 'classe' or (${t.context} = 'tournoi' and ${t.tournamentId} is not null)`),
    regle("attempts_tournoi_en_ligne_ck", sql`${t.context} <> 'tournoi' or not ${t.offline}`),
    regle("attempts_points_ck", sql`${t.points} between 0 and ${t.maxPoints} and ${t.points} % 5 = 0`),
    regle("attempts_reussite_ck", sql`${t.firstTryCorrect} between 0 and ${t.itemCount}`),
    regle("attempts_fin_ck", sql`(${t.status} = 'terminee') = (${t.finishedAt} is not null)`),
    regle("attempts_duree_ck", sql`${t.durationSeconds} between 0 and 86400`),
  ],
);

export const attemptEvents = pgTable(
  "attempt_events",
  {
    id: identifiant(),
    attemptId: uuid("attempt_id").notNull().references(() => attempts.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    kind: choix("kind", ["reponse", "indice", "bonus", "aide"]).notNull(),
    gameItemId: uuid("game_item_id").references(() => gameItems.id, { onDelete: "set null" }),
    answer: jsonb("answer").$type<unknown>(),
    correct: boolean("correct"),
    firstTry: boolean("first_try").notNull().default(true),
    points: smallint("points").notNull().default(0),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.gameItemId),
    uniqueIndex("attempt_events_uq").on(t.attemptId, t.seq),
    parmi(t.kind, ["reponse", "indice", "bonus", "aide"]),
    regle("attempt_events_points_ck", sql`${t.points} in (0, 5, 10)`),
  ],
);

/** Où en est l'élève sur une notion. `class_id` vide : jeux à la maison. */
export const skillProgress = pgTable(
  "skill_progress",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    skillSlug: text("skill_slug").notNull().references(() => skills.slug, { onDelete: "restrict" }),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }),
    percent: smallint("percent").notNull(),
    frequentError: text("frequent_error"),
    errorExample: text("error_example"),
    updatedAt: majLe(),
  },
  (t) => [
    unique("skill_progress_uq").on(t.studentId, t.skillSlug, t.classId).nullsNotDistinct(),
    ...indexe(t.classId, t.skillSlug),
    regle("skill_progress_percent_ck", sql`${t.percent} between 0 and 100`),
  ],
);

/** Une mesure par semaine. `skill_slug` vide : moyenne de toutes les notions. */
export const skillHistory = pgTable(
  "skill_history",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    skillSlug: text("skill_slug").references(() => skills.slug, { onDelete: "restrict" }),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }),
    weekStart: date("week_start", { mode: "string" }).notNull(),
    percent: smallint("percent").notNull(),
  },
  (t) => [
    unique("skill_history_uq").on(t.studentId, t.skillSlug, t.classId, t.weekStart).nullsNotDistinct(),
    ...indexe(t.classId, t.skillSlug),
    regle("skill_history_percent_ck", sql`${t.percent} between 0 and 100`),
  ],
);

/** Une phrase par élève et par classe : « ce qui bloque ». */
export const studentInsights = pgTable(
  "student_insights",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    classId: uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    updatedAt: majLe(),
  },
  (t) => [...indexe(t.classId), uniqueIndex("student_insights_uq").on(t.studentId, t.classId), longueur(t.body, 400)],
);

/** Temps par jour. Jeu ou leçon, en classe ou à la maison. */
export const playTime = pgTable(
  "play_time",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }),
    activity: choix("activity", ["jeu", "lecon"]).notNull(),
    minutes: smallint("minutes").notNull(),
  },
  (t) => [
    unique("play_time_uq").on(t.studentId, t.day, t.classId, t.activity).nullsNotDistinct(),
    index("play_time_class_id_idx").on(t.classId, t.day),
    parmi(t.activity, ["jeu", "lecon"]),
    regle("play_time_minutes_ck", sql`${t.minutes} between 0 and 1440`),
  ],
);

export const submissions = pgTable(
  "submissions",
  {
    id: identifiant(),
    assignmentId: uuid("assignment_id").notNull(),
    classId: uuid("class_id").notNull(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    version: smallint("version").notNull().default(1),
    body: text("body").notNull(),
    status: choix("status", ["rendu", "corrige", "a_reprendre"]).notNull().default("rendu"),
    submittedAt: moment("submitted_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("submissions_uq").on(t.assignmentId, t.studentId, t.version),
    index("submissions_defi_idx").on(t.assignmentId, t.classId),
    index("submissions_classe_idx").on(t.classId, t.status, t.submittedAt),
    ...indexe(t.studentId),
    foreignKey({ columns: [t.assignmentId, t.classId], foreignColumns: [assignments.id, assignments.classId], name: "submissions_defi_fk" }).onDelete("cascade"),
    longueur(t.body, 5000),
    parmi(t.status, ["rendu", "corrige", "a_reprendre"]),
  ],
);

export const AVIS = ["a_revoir", "bien", "tres_bien"] as const;
/** Réponse de l'enseignant. L'élève ne la voit qu'une fois envoyée. L'avis de l'IA reste dans `ai_jobs`. */
export const feedback = pgTable(
  "feedback",
  {
    id: identifiant(),
    submissionId: uuid("submission_id").notNull().references(() => submissions.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    ideas: choix("ideas", AVIS),
    sentences: choix("sentences", AVIS),
    message: text("message").notNull().default(""),
    sentAt: moment("sent_at"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [uniqueIndex("feedback_submission_uq").on(t.submissionId), ...indexe(t.authorId), parmi(t.ideas, AVIS), parmi(t.sentences, AVIS), longueur(t.message, 1000, 0)],
);

/** Semaine de l'enseignant (PrfPlan). */
export const planItems = pgTable(
  "plan_items",
  {
    id: identifiant(),
    classId: uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    position: smallint("position").notNull().default(0),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
    assignmentId: uuid("assignment_id").references(() => assignments.id, { onDelete: "set null" }),
    byAi: boolean("by_ai").notNull().default(false),
    createdAt: creeLe(),
  },
  (t) => [uniqueIndex("plan_items_uq").on(t.classId, t.day, t.position), ...indexe(t.lessonId, t.assignmentId), longueur(t.title, 120)],
);

/** Partie au tableau, sans appareil : aucune donnée d'élève, seulement une estimation de la classe. */
export const boardSessions = pgTable(
  "board_sessions",
  {
    id: identifiant(),
    classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }),
    hostId: uuid("host_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    assignmentId: uuid("assignment_id").references(() => assignments.id, { onDelete: "set null" }),
    currentQuestion: smallint("current_question").notNull().default(1),
    /** { "3": "presque_tous" } : presque_tous, moitie ou peu. */
    estimates: jsonb("estimates").$type<Record<string, "presque_tous" | "moitie" | "peu">>().notNull().default({}),
    finishedAt: moment("finished_at"),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.classId, t.hostId, t.gameId, t.assignmentId)],
);

/** Bilan du dimanche, figé à l'envoi. */
export const weeklyReports = pgTable(
  "weekly_reports",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    weekStart: date("week_start", { mode: "string" }).notNull(),
    goodSkill: text("good_skill").references(() => skills.slug, { onDelete: "restrict" }),
    goodDetail: text("good_detail").notNull(),
    hardSkill: text("hard_skill").references(() => skills.slug, { onDelete: "restrict" }),
    hardDetail: text("hard_detail").notNull(),
    familyActivity: text("family_activity").notNull(),
    challengesDone: smallint("challenges_done").notNull(),
    challengesTotal: smallint("challenges_total").notNull(),
    sentAt: moment("sent_at"),
    createdAt: creeLe(),
  },
  (t) => [
    uniqueIndex("weekly_reports_uq").on(t.studentId, t.weekStart),
    ...indexe(t.goodSkill, t.hardSkill),
    regle("weekly_reports_defis_ck", sql`${t.challengesDone} between 0 and ${t.challengesTotal}`),
    regle("weekly_reports_lundi_ck", sql`extract(isodow from ${t.weekStart}) = 1`),
  ],
);
