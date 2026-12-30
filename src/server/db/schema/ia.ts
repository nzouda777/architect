import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, text, uniqueIndex, uuid, date } from "drizzle-orm/pg-core";
import { choix, creeLe, identifiant, indexe, moment, parmi, regle } from "./outils";
import { users } from "./identite";
import { courses, games, gameTemplates } from "./contenu";
import { submissions } from "./travail";

export const GENRES_IA = ["analyse", "proposition", "ligne", "avis_correction", "planification"] as const;
/** Une tâche de l'IA. Reprise possible. Le résultat n'est visible que de la personne qui l'a demandée. */
export const aiJobs = pgTable(
  "ai_jobs",
  {
    id: identifiant(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: choix("kind", GENRES_IA).notNull(),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "cascade" }),
    templateSlug: text("template_slug").references(() => gameTemplates.slug, { onDelete: "restrict" }),
    gameId: uuid("game_id").references(() => games.id, { onDelete: "set null" }),
    submissionId: uuid("submission_id").references(() => submissions.id, { onDelete: "cascade" }),
    status: choix("status", ["attente", "en_cours", "pret", "valide", "abandonne", "echec"]).notNull().default("attente"),
    /** Note franche du modèle de jeu pour ce cours. */
    fit: choix("fit", ["tres_adapte", "adapte", "informations_manquantes"]),
    fitReason: text("fit_reason"),
    /** Réglages de la demande : classe, durée, difficulté (StudioIA). Jamais un nom d'élève. */
    options: jsonb("options").$type<Record<string, unknown>>().notNull().default({}),
    result: jsonb("result").$type<Record<string, unknown>>(),
    /** Code d'erreur, jamais le texte du cours. */
    errorCode: text("error_code"),
    tries: integer("tries").notNull().default(0),
    startedAt: moment("started_at"),
    finishedAt: moment("finished_at"),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.courseId, t.templateSlug, t.gameId, t.submissionId),
    index("ai_jobs_user_id_idx").on(t.userId, t.createdAt),
    index("ai_jobs_file_idx").on(t.createdAt).where(sql`${t.status} in ('attente', 'en_cours')`),
    uniqueIndex("ai_jobs_proposition_uq").on(t.courseId, t.templateSlug).where(sql`${t.kind} = 'proposition' and ${t.status} not in ('echec', 'abandonne')`),
    parmi(t.kind, GENRES_IA),
    parmi(t.status, ["attente", "en_cours", "pret", "valide", "abandonne", "echec"]),
    parmi(t.fit, ["tres_adapte", "adapte", "informations_manquantes"]),
  ],
);

/** Coût de chaque appel, pour le budget du mois. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: identifiant(),
    jobId: uuid("job_id").references(() => aiJobs.id, { onDelete: "set null" }),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    /** Un appel coûte souvent moins d'un cent : compté en millièmes de cent. */
    costMillicents: integer("cost_millicents").notNull().default(0),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.jobId, t.createdAt), regle("ai_usage_ck", sql`least(${t.inputTokens}, ${t.outputTokens}, ${t.costMillicents}) >= 0`)],
);

export const COMPTEURS = ["jeu_ia", "export"] as const;
/** Quota par période. Écrit seulement par `consommerQuota()` : une requête atomique. */
export const usageCounters = pgTable(
  "usage_counters",
  {
    id: identifiant(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    counter: choix("counter", COMPTEURS).notNull(),
    periodStart: date("period_start", { mode: "string" }).notNull(),
    used: integer("used").notNull().default(0),
    updatedAt: moment("updated_at").notNull().defaultNow(),
  },
  (t) => [
    ...indexe(t.userId),
    uniqueIndex("usage_counters_uq").on(t.userId, t.counter, t.periodStart),
    parmi(t.counter, COMPTEURS),
    regle("usage_counters_used_ck", sql`${t.used} >= 0`),
  ],
);
