import { sql } from "drizzle-orm";
import { boolean, index, integer, pgTable, smallint, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { annee, anneeValide, choix, creeLe, identifiant, indexe, longueur, majLe, moment, parmi, regle } from "./outils";
import { users } from "./identite";
import { classes, students } from "./ecole";
import { games } from "./contenu";
import { attempts } from "./travail";

// --- Maison -------------------------------------------------------------------

/** Décors à poser, avec leur prix en briques. Table de référence. */
export const houseCatalog = pgTable(
  "house_catalog",
  {
    slug: text("slug").primaryKey(),
    name: text("name").notNull(),
    bricks: smallint("bricks").notNull(),
    position: smallint("position").notNull(),
    active: boolean("active").notNull().default(true),
  },
  (t) => [regle("house_catalog_bricks_ck", sql`${t.bricks} > 0`)],
);

export const houseItems = pgTable(
  "house_items",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    itemSlug: text("item_slug").notNull().references(() => houseCatalog.slug, { onDelete: "restrict" }),
    placed: boolean("placed").notNull().default(true),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.studentId, t.itemSlug), uniqueIndex("house_items_uq").on(t.studentId, t.itemSlug)],
);

/**
 * Mouvements de briques. Jamais un total.
 * Un gain est écrit par la base quand une partie se termine, une dépense par `app.acheter_decor()`.
 */
export const brickLedger = pgTable(
  "brick_ledger",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    reason: choix("reason", ["partie", "decor", "depart", "correction"]).notNull(),
    attemptId: uuid("attempt_id").references(() => attempts.id, { onDelete: "cascade" }),
    houseItemId: uuid("house_item_id").references(() => houseItems.id, { onDelete: "cascade" }),
    createdAt: creeLe(),
  },
  (t) => [
    index("brick_ledger_student_id_idx").on(t.studentId, t.createdAt),
    // Une partie ne paie qu'une fois, un décor ne se paie qu'une fois.
    uniqueIndex("brick_ledger_attempt_uq").on(t.attemptId),
    uniqueIndex("brick_ledger_house_item_uq").on(t.houseItemId),
    parmi(t.reason, ["partie", "decor", "depart", "correction"]),
    regle(
      "brick_ledger_sens_ck",
      sql`case ${t.reason} when 'partie' then ${t.delta} > 0 and ${t.attemptId} is not null when 'decor' then ${t.delta} < 0 and ${t.houseItemId} is not null else true end`,
    ),
  ],
);

/** Les badges possibles. Table de référence. */
export const badges = pgTable("badges", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  position: smallint("position").notNull(),
});

export const studentBadges = pgTable(
  "student_badges",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    badgeSlug: text("badge_slug").notNull().references(() => badges.slug, { onDelete: "restrict" }),
    earnedAt: moment("earned_at").notNull().defaultNow(),
  },
  (t) => [...indexe(t.studentId, t.badgeSlug), uniqueIndex("student_badges_uq").on(t.studentId, t.badgeSlug)],
);

// --- Tournois -------------------------------------------------------------------

export const tournaments = pgTable(
  "tournaments",
  {
    id: identifiant(),
    name: text("name").notNull(),
    gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "restrict" }),
    /** Rempli : tournoi d'une classe, créé par son enseignant. Vide : tournoi public par année. */
    classId: uuid("class_id").references(() => classes.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    /** Classe seulement : les trois premiers, par équipes, aucun classement. */
    display: choix("display", ["trois_premiers", "equipes", "aucun"]).notNull().default("trois_premiers"),
    reward: choix("reward", ["badge", "bourse"]).notNull().default("badge"),
    /** Date de l'avis juridique. Sans lui, la base refuse une bourse. */
    legalOpinionAt: moment("legal_opinion_at"),
    status: choix("status", ["brouillon", "programme", "ouvert", "termine"]).notNull().default("programme"),
    startsAt: moment("starts_at").notNull(),
    endsAt: moment("ends_at").notNull(),
    finalAt: moment("final_at"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.gameId, t.classId, t.createdBy),
    index("tournaments_statut_idx").on(t.status, t.endsAt),
    longueur(t.name, 120),
    parmi(t.display, ["trois_premiers", "equipes", "aucun"]),
    parmi(t.reward, ["badge", "bourse"]),
    parmi(t.status, ["brouillon", "programme", "ouvert", "termine"]),
    regle("tournaments_dates_ck", sql`${t.startsAt} < ${t.endsAt}`),
    regle("tournaments_bourse_ck", sql`${t.reward} <> 'bourse' or ${t.legalOpinionAt} is not null`),
  ],
);

/** Une ligue par année scolaire dans un tournoi. */
export const leagues = pgTable(
  "leagues",
  {
    id: identifiant(),
    tournamentId: uuid("tournament_id").notNull().references(() => tournaments.id, { onDelete: "cascade" }),
    grade: annee().notNull(),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.tournamentId), uniqueIndex("leagues_uq").on(t.tournamentId, t.grade), anneeValide(t.grade)],
);

export const tournamentEntries = pgTable(
  "tournament_entries",
  {
    id: identifiant(),
    leagueId: uuid("league_id").notNull().references(() => leagues.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    /** Copie du nom de jeu au moment de l'inscription. */
    pseudo: text("pseudo").notNull(),
    finalist: boolean("finalist").notNull().default(false),
    readyAt: moment("ready_at"),
    checkStatus: choix("check_status", ["ok", "a_verifier", "valide", "refuse"]).notNull().default("ok"),
    checkReason: choix("check_reason", ["score_inhabituel", "double_compte"]),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.leagueId, t.studentId),
    uniqueIndex("tournament_entries_uq").on(t.leagueId, t.studentId),
    uniqueIndex("tournament_entries_pseudo_uq").on(t.leagueId, t.pseudo),
    parmi(t.checkStatus, ["ok", "a_verifier", "valide", "refuse"]),
    parmi(t.checkReason, ["score_inhabituel", "double_compte"]),
  ],
);

export const titles = pgTable(
  "titles",
  {
    id: identifiant(),
    studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
    tournamentId: uuid("tournament_id").references(() => tournaments.id, { onDelete: "set null" }),
    label: text("label").notNull(),
    period: text("period").notNull(),
    awardedAt: moment("awarded_at").notNull().defaultNow(),
  },
  (t) => [...indexe(t.studentId, t.tournamentId), uniqueIndex("titles_uq").on(t.studentId, t.label, t.period)],
);

/** Contestation d'un résultat, ouverte par un parent ou un enseignant. Tranchée par `app.trancher_contestation()` seulement. */
export const appeals = pgTable(
  "appeals",
  {
    id: identifiant(),
    entryId: uuid("entry_id").notNull().references(() => tournamentEntries.id, { onDelete: "cascade" }),
    openedBy: uuid("opened_by").references(() => users.id, { onDelete: "set null" }),
    reason: text("reason").notNull(),
    status: choix("status", ["ouverte", "acceptee", "refusee"]).notNull().default("ouverte"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: moment("decided_at"),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.entryId, t.openedBy, t.decidedBy), longueur(t.reason, 1000), parmi(t.status, ["ouverte", "acceptee", "refusee"]), regle("appeals_decision_ck", sql`(${t.status} = 'ouverte') = (${t.decidedAt} is null)`)],
);
