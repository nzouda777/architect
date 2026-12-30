import { sql } from "drizzle-orm";
import { boolean, index, pgTable, smallint, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { choix, creeLe, identifiant, indexe, longueur, majLe, moment, parmi, regle } from "./outils";
import { users } from "./identite";
import { classes, students } from "./ecole";

/** Fil entre un enseignant et un parent, ou d'un enseignant vers tous les parents d'une classe. */
export const threads = pgTable(
  "threads",
  {
    id: identifiant(),
    kind: choix("kind", ["prive", "classe"]).notNull().default("prive"),
    classId: uuid("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    teacherId: uuid("teacher_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id").references(() => users.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").references(() => students.id, { onDelete: "cascade" }),
    subject: text("subject"),
    lastMessageAt: moment("last_message_at"),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.classId, t.studentId),
    index("threads_teacher_id_idx").on(t.teacherId, t.lastMessageAt),
    index("threads_parent_id_idx").on(t.parentId, t.lastMessageAt),
    uniqueIndex("threads_prive_uq").on(t.classId, t.teacherId, t.parentId, t.studentId).where(sql`${t.kind} = 'prive'`),
    uniqueIndex("threads_classe_uq").on(t.classId, t.teacherId).where(sql`${t.kind} = 'classe'`),
    parmi(t.kind, ["prive", "classe"]),
    regle("threads_membres_ck", sql`(${t.kind} = 'prive') = (${t.parentId} is not null and ${t.studentId} is not null)`),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: identifiant(),
    threadId: uuid("thread_id").notNull().references(() => threads.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    /** Fil privé : lu par l'autre personne. */
    readAt: moment("read_at"),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.senderId), index("messages_thread_id_idx").on(t.threadId, t.createdAt), longueur(t.body, 4000)],
);

/** Nouvelles d'un élève ou d'un adulte, jamais les deux. */
export const notifications = pgTable(
  "notifications",
  {
    id: identifiant(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    studentId: uuid("student_id").references(() => students.id, { onDelete: "cascade" }),
    kind: choix("kind", ["defi", "badge", "ligue", "correction", "message", "jeu_ia", "carte_bloquee", "compte", "paiement"]).notNull(),
    title: text("title").notNull(),
    body: text("body"),
    /** Écran visé et objet : jamais un texte d'utilisateur dans une adresse. */
    screen: text("screen"),
    targetId: uuid("target_id"),
    /** Une tâche relancée ne crée pas de doublon. */
    dedupeKey: text("dedupe_key").unique(),
    readAt: moment("read_at"),
    createdAt: creeLe(),
  },
  (t) => [
    index("notifications_user_id_idx").on(t.userId, t.createdAt),
    index("notifications_student_id_idx").on(t.studentId, t.createdAt),
    parmi(t.kind, ["defi", "badge", "ligue", "correction", "message", "jeu_ia", "carte_bloquee", "compte", "paiement"]),
    regle("notifications_destinataire_ck", sql`num_nonnulls(${t.userId}, ${t.studentId}) = 1`),
  ],
);

export const PUBLICS = ["enseignants", "parents", "ecoles", "eleves"] as const;
export const announcements = pgTable(
  "announcements",
  {
    id: identifiant(),
    message: text("message").notNull(),
    audiences: text("audiences").array().notNull(),
    commercial: boolean("commercial").notNull().default(false),
    status: choix("status", ["brouillon", "programmee", "retiree"]).notNull().default("brouillon"),
    startsAt: moment("starts_at").notNull(),
    endsAt: moment("ends_at").notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.createdBy),
    index("announcements_periode_idx").on(t.status, t.startsAt, t.endsAt),
    longueur(t.message, 300),
    parmi(t.status, ["brouillon", "programmee", "retiree"]),
    regle("announcements_dates_ck", sql`${t.startsAt} < ${t.endsAt}`),
    regle("announcements_audiences_ck", sql`cardinality(${t.audiences}) > 0 and ${t.audiences} <@ array['enseignants', 'parents', 'ecoles', 'eleves']`),
    regle("announcements_eleves_ck", sql`not (${t.commercial} and 'eleves' = any (${t.audiences}))`),
  ],
);

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: identifiant(),
    /** Vide si la demande vient du site public. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactRole: choix("contact_role", ["enseignant", "direction", "parent", "autre"]).notNull().default("autre"),
    subject: text("subject").notNull(),
    source: choix("source", ["contact", "compte", "soumission", "confidentialite", "adresse_refusee"]).notNull().default("contact"),
    priority: choix("priority", ["normale", "urgente"]).notNull().default("normale"),
    status: choix("status", ["nouveau", "en_cours", "clos"]).notNull().default("nouveau"),
    /** Note interne pour l'équipe, jamais envoyée. */
    internalNote: text("internal_note"),
    assignedTo: uuid("assigned_to").references(() => users.id, { onDelete: "set null" }),
    closedAt: moment("closed_at"),
    createdAt: creeLe(),
    updatedAt: majLe(),
  },
  (t) => [
    ...indexe(t.userId, t.assignedTo),
    index("support_tickets_statut_idx").on(t.status, t.createdAt),
    longueur(t.subject, 200),
    parmi(t.contactRole, ["enseignant", "direction", "parent", "autre"]),
    parmi(t.source, ["contact", "compte", "soumission", "confidentialite", "adresse_refusee"]),
    parmi(t.priority, ["normale", "urgente"]),
    parmi(t.status, ["nouveau", "en_cours", "clos"]),
  ],
);

export const supportMessages = pgTable(
  "support_messages",
  {
    id: identifiant(),
    ticketId: uuid("ticket_id").notNull().references(() => supportTickets.id, { onDelete: "cascade" }),
    fromStaff: boolean("from_staff").notNull().default(false),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.authorId), index("support_messages_ticket_id_idx").on(t.ticketId, t.createdAt), longueur(t.body, 5000)],
);

/** Signalement d'un contenu ou d'un message. Il ouvre l'accès de l'équipe au fil visé, et à lui seul. */
export const reports = pgTable(
  "reports",
  {
    id: identifiant(),
    targetKind: choix("target_kind", ["fil", "jeu", "bibliotheque"]).notNull(),
    targetId: uuid("target_id").notNull(),
    reason: text("reason").notNull(),
    reportedBy: uuid("reported_by").references(() => users.id, { onDelete: "set null" }),
    status: choix("status", ["ouvert", "traite"]).notNull().default("ouvert"),
    handledBy: uuid("handled_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: creeLe(),
  },
  (t) => [
    ...indexe(t.reportedBy, t.handledBy),
    index("reports_cible_idx").on(t.targetKind, t.targetId),
    longueur(t.reason, 1000),
    parmi(t.targetKind, ["fil", "jeu", "bibliotheque"]),
    parmi(t.status, ["ouvert", "traite"]),
  ],
);

/** « Cette réponse vous a-t-elle aidé ? » Aucun lien avec une personne. */
export const helpVotes = pgTable(
  "help_votes",
  {
    id: identifiant(),
    article: text("article").notNull(),
    helpful: boolean("helpful").notNull(),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.article)],
);

/** Trace des courriels envoyés, sans adresse ni texte. La clé empêche un second envoi. */
export const emailLog = pgTable(
  "email_log",
  {
    id: identifiant(),
    template: text("template").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    dedupeKey: text("dedupe_key").notNull().unique(),
    status: choix("status", ["a_envoyer", "envoye", "echec"]).notNull().default("a_envoyer"),
    tries: smallint("tries").notNull().default(0),
    providerId: text("provider_id"),
    /** L'objet du courriel, par exemple un bilan. Le texte se fabrique à l'envoi : rien n'est copié ici. */
    targetId: uuid("target_id"),
    sentAt: moment("sent_at"),
    createdAt: creeLe(),
  },
  (t) => [...indexe(t.userId), index("email_log_statut_idx").on(t.status, t.createdAt), parmi(t.status, ["a_envoyer", "envoye", "echec"])],
);
