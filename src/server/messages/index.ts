import "server-only";
import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import { adressePage, ecrire } from "@/server/acces/courriels";

// Messages entre un parent et l'enseignant de son enfant, et personne d'autre. Sert aux deux côtés : FamMessages et PrfMessages.
// Toutes les fonctions reçoivent la transaction de la personne connectée : la base refuse aussi ce qui n'est pas à elle.

export type Cote = "famille" | "enseignant";
export const TEXTE_MAX = 2000;

/** Les quatre personnes d'une conversation. Un parent et un enseignant en ont une par enfant et par classe. */
export interface Fil {
  classe: string;
  enseignant: string;
  parent: string;
  eleve: string;
}
export interface Conversation extends Fil {
  /** `null` : rien n'est encore écrit. */
  id: string | null;
  /** L'autre personne : « Mme Gagnon », ou son nom. Vide, comme la classe et le prénom, quand le lien n'existe plus. */
  avec: string;
  nomClasse: string;
  prenom: string;
  /** Faux : l'enfant a changé de classe, ou l'enseignant est parti. On lit, on n'écrit plus. */
  ouverte: boolean;
  dernierLe: Date | null;
  nonLus: number;
}

/** Toutes les conversations possibles de la personne, la plus récente d'abord. */
export async function lireConversations(tx: Tx, cote: Cote, moi: string): Promise<Conversation[]> {
  const r = await tx.execute<{ id: string | null; classe: string; enseignant: string; parent: string; eleve: string; avec: string | null; nom_classe: string | null; prenom: string | null; ouverte: boolean; dernier: string | Date | null; non_lus: number }>(sql`
    with possibles as (
      select ct.class_id as classe, ct.user_id as enseignant, g.user_id as parent, g.student_id as eleve, true as ouverte
      from guardianships g
      join enrollments e on e.student_id = g.student_id and e.left_at is null
      join class_teachers ct on ct.class_id = e.class_id
      where ${cote === "famille" ? sql`g.user_id` : sql`ct.user_id`} = ${moi}::uuid and g.user_id <> ct.user_id
      union
      select f.class_id, f.teacher_id, f.parent_id, f.student_id, false from threads f
      where f.kind = 'prive' and ${cote === "famille" ? sql`f.parent_id` : sql`f.teacher_id`} = ${moi}::uuid
    ), uniques as (select classe, enseignant, parent, eleve, bool_or(ouverte) as ouverte from possibles group by 1, 2, 3, 4)
    select f.id, u.classe, u.enseignant, u.parent, u.eleve, coalesce(p.nom_affiche, p.nom) as avec, k.name as nom_classe, s.first_name as prenom, u.ouverte,
      greatest(f.last_message_at, (select max(m.created_at) from messages m join threads c on c.id = m.thread_id where ${cote === "famille"} and c.kind = 'classe' and c.class_id = u.classe and c.teacher_id = u.enseignant)) as dernier,
      (select count(*)::int from messages m where m.thread_id = f.id and m.sender_id is distinct from ${moi}::uuid and m.read_at is null) as non_lus
    from uniques u
    left join classes k on k.id = u.classe
    left join students s on s.id = u.eleve
    left join threads f on f.kind = 'prive' and f.class_id = u.classe and f.teacher_id = u.enseignant and f.parent_id = u.parent and f.student_id = u.eleve
    left join app.adultes_proches() p on p.id = ${cote === "famille" ? sql`u.enseignant` : sql`u.parent`}
    where s.erase_by is null
    order by dernier desc nulls last, s.first_name, k.name, avec`);
  return r.rows.map((l) => ({ id: l.id, classe: l.classe, enseignant: l.enseignant, parent: l.parent, eleve: l.eleve, avec: l.avec ?? "", nomClasse: l.nom_classe ?? "", prenom: l.prenom ?? "", ouverte: l.ouverte, dernierLe: l.dernier ? new Date(l.dernier) : null, nonLus: l.non_lus }));
}

export interface MessageLu {
  id: string;
  deMoi: boolean;
  texte: string;
  le: Date;
  lu: boolean;
}
const DERNIERS = 100;
/** Les cent derniers messages, du plus ancien au plus récent, avec ceux que l'enseignant envoie à toute la classe. */
export async function lireMessages(tx: Tx, c: Fil & { id: string | null }, moi: string): Promise<MessageLu[]> {
  const f = t.threads;
  const m = t.messages;
  const l = await tx
    .select({ id: m.id, de: m.senderId, texte: m.body, le: m.createdAt, luLe: m.readAt })
    .from(m)
    .innerJoin(f, eq(f.id, m.threadId))
    .where(or(c.id ? eq(f.id, c.id) : undefined, and(eq(f.kind, "classe"), eq(f.classId, c.classe), eq(f.teacherId, c.enseignant))))
    .orderBy(desc(m.createdAt), desc(m.id))
    .limit(DERNIERS);
  return l.reverse().map((x) => ({ id: x.id, deMoi: x.de === moi, texte: x.texte, le: x.le, lu: x.luLe !== null }));
}

async function trouverFil(tx: Tx, f: Fil): Promise<string | null> {
  const [l] = await tx.select({ id: t.threads.id }).from(t.threads).where(and(eq(t.threads.kind, "prive"), eq(t.threads.classId, f.classe), eq(t.threads.teacherId, f.enseignant), eq(t.threads.parentId, f.parent), eq(t.threads.studentId, f.eleve)));
  return l?.id ?? null;
}

/** Cette personne peut-elle écrire dans cette conversation ? Les liens de parenté et de classe sont relus à chaque message. */
async function permis(tx: Tx, f: Fil, cote: Cote, moi: string): Promise<boolean> {
  if ((cote === "famille" ? f.parent : f.enseignant) !== moi || f.parent === f.enseignant) return false;
  const r = await tx.execute<{ ok: boolean }>(sql`select app.enseigne(${f.enseignant}::uuid, ${f.classe}::uuid, ${f.eleve}::uuid) and app.parent_de(${f.parent}::uuid, ${f.eleve}::uuid) as ok`);
  return r.rows[0]?.ok ?? false;
}

/** Écrit un message. Le fil se crée au premier. `prevenir` : l'autre personne n'a encore aucun message non lu, un courriel part une seule fois. */
export async function ecrireMessage(tx: Tx, f: Fil, cote: Cote, moi: string, texte: string): Promise<{ etat: "envoye"; fil: string; prevenir: boolean } | { etat: "impossible" }> {
  if (!(await permis(tx, f, cote, moi))) return { etat: "impossible" };
  let fil = await trouverFil(tx, f);
  if (!fil) {
    await tx.insert(t.threads).values({ id: uuidV7(), kind: "prive", classId: f.classe, teacherId: f.enseignant, parentId: f.parent, studentId: f.eleve }).onConflictDoNothing();
    fil = await trouverFil(tx, f);
  }
  if (!fil) return { etat: "impossible" };
  const attend = await tx.select({ id: t.messages.id }).from(t.messages).where(and(eq(t.messages.threadId, fil), eq(t.messages.senderId, moi), isNull(t.messages.readAt))).limit(1);
  await tx.insert(t.messages).values({ threadId: fil, senderId: moi, body: texte });
  return { etat: "envoye", fil, prevenir: attend.length === 0 };
}

/** La personne a la conversation sous les yeux. */
export async function marquerLus(tx: Tx, filId: string, moi: string): Promise<void> {
  await tx.update(t.messages).set({ readAt: sql`now()` }).where(and(eq(t.messages.threadId, filId), isNull(t.messages.readAt), or(isNull(t.messages.senderId), ne(t.messages.senderId, moi))));
}

/** Fil privé dont la personne est membre. Sert de contrôle de ligne. */
export async function estMembre(tx: Tx, filId: string, cote: Cote, moi: string): Promise<boolean> {
  const f = t.threads;
  return (await tx.select({ id: f.id }).from(f).where(and(eq(f.id, filId), eq(f.kind, "prive"), eq(cote === "famille" ? f.parentId : f.teacherId, moi)))).length > 0;
}

/** Signaler ouvre le fil à l'équipe, et ce fil seulement. Un second signalement encore ouvert n'ajoute rien. */
export async function signalerFil(tx: Tx, filId: string, moi: string, raison: string): Promise<"signale" | "deja"> {
  const r = t.reports;
  const ouvert = await tx.select({ id: r.id }).from(r).where(and(eq(r.targetKind, "fil"), eq(r.targetId, filId), eq(r.reportedBy, moi), eq(r.status, "ouvert"))).limit(1);
  if (ouvert.length) return "deja";
  await tx.insert(r).values({ targetKind: "fil", targetId: filId, reason: raison, reportedBy: moi });
  return "signale";
}

/** Après la réponse : un courriel sans nom ni texte, si la personne l'accepte. À appeler dans `ensuite`. */
export async function prevenir(destinataire: string, cote: Cote, cle: string): Promise<void> {
  const [u] = await avecSysteme("avis de message", (tx) => tx.select({ courriel: t.users.email, avis: t.userSettings.emailPreferences }).from(t.users).leftJoin(t.userSettings, eq(t.userSettings.userId, t.users.id)).where(and(eq(t.users.id, destinataire), inArray(t.users.status, ["actif"]))));
  if (!u || u.avis?.message === false) return;
  // `cote` : celui qui a écrit. L'autre ouvre son espace.
  await ecrire("messageRecu", u.courriel, { adresse: adressePage(cote === "famille" ? "/enseignant/messages" : "/famille/messages") }, `message-${cle}`);
}

/** Le dernier message reçu par un parent, pour son accueil. */
export async function dernierRecu(tx: Tx, moi: string, conversations: readonly Conversation[]): Promise<{ avec: string; le: Date; reponse: boolean; lu: boolean } | null> {
  for (const c of conversations) {
    if (!c.id) continue;
    const l = await tx.select({ de: t.messages.senderId, le: t.messages.createdAt, luLe: t.messages.readAt }).from(t.messages).where(eq(t.messages.threadId, c.id)).orderBy(asc(t.messages.createdAt), asc(t.messages.id));
    const dernier = l.at(-1);
    if (dernier && dernier.de !== moi) return { avec: c.avec, le: dernier.le, reponse: l.some((x) => x.de === moi), lu: dernier.luLe !== null };
  }
  return null;
}
