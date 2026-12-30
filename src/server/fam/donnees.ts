import "server-only";
import { and, asc, desc, eq, gt, inArray, lte, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { dateLongue } from "@/i18n/echeance";
import { messages } from "@/messages";
import { changerAccord } from "@/server/acces/accords";
import { adressePage, ecrire } from "@/server/acces/courriels";
import type { Adulte } from "@/server/acces/identite";
import { titresJoues } from "@/server/eleve/titres";
import { texteAccord } from "@/server/acces/textes-accord";
import { effacerFichiersEleve } from "@/server/fichiers/eleve";
import { avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import type { Feuille } from "@/server/fichiers/tableur";

// Accord, copie, correction et suppression des données d'un enfant (FamDonnees, FamCopie).

const PORTEES = ["compte", "tournois", "partage"] as const;

export async function lireAccords(tx: Tx, eleveId: string) {
  const c = t.consents;
  const l = await tx.selectDistinctOn([c.scope], { portee: c.scope, oui: c.granted, le: c.signedAt, nom: c.signerName }).from(c).where(eq(c.studentId, eleveId)).orderBy(c.scope, desc(c.signedAt), desc(c.id));
  const [v] = await tx.select({ version: t.consentVersions.version, textes: t.consentVersions.texts }).from(t.consentVersions).orderBy(desc(t.consentVersions.version)).limit(1);
  const compte = l.find((x) => x.portee === "compte");
  const dernier = l.reduce<(typeof l)[number] | null>((a, b) => (!a || b.le > a.le ? b : a), null);
  return {
    accords: Object.fromEntries(PORTEES.map((p) => [p, l.find((x) => x.portee === p)?.oui ?? false])) as Record<(typeof PORTEES)[number], boolean>,
    derniere: dernier ? { donne: compte?.oui ?? false, date: dateLongue(dernier.le), nom: dernier.nom } : null,
    exact: v ? { version: v.version, textes: Object.fromEntries(PORTEES.map((p) => [p, texteAccord(v.textes[p], null)])) as Record<(typeof PORTEES)[number], string> } : undefined,
  };
}

// ---------------------------------------------------------------- Copie

/** La copie reste ouverte sept jours, pour le parent qui l'a demandée. */
const JOURS_COPIE = 7;

export type EtatCopie = { etat: "attente" } | { etat: "prete"; avant: Date } | { etat: "aucune" };
export async function etatCopie(tx: Tx, eleveId: string, moi: string): Promise<EtatCopie> {
  const r = t.dataRequests;
  const [d] = await tx.select({ statut: r.status, faite: r.doneAt }).from(r).where(and(eq(r.kind, "copie"), eq(r.studentId, eleveId), eq(r.requestedBy, moi), inArray(r.status, ["recue", "en_cours", "faite"]))).orderBy(desc(r.createdAt)).limit(1);
  if (!d) return { etat: "aucune" };
  if (d.statut !== "faite" || !d.faite) return { etat: "attente" };
  // L'heure vraie, pas celle de la démonstration : c'est un droit d'accès.
  const avant = new Date(d.faite.getTime() + JOURS_COPIE * 86_400_000);
  return avant > new Date() ? { etat: "prete", avant } : { etat: "aucune" };
}

/** Rend `null` si une copie est déjà en route ou ouverte : deux clics ne font pas deux demandes. */
export async function enregistrerDemandeCopie(tx: Tx, eleveId: string, moi: string): Promise<string | null> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`copie:${moi}:${eleveId}`}))`);
  if ((await etatCopie(tx, eleveId, moi)).etat !== "aucune") return null;
  const id = uuidV7();
  await tx.insert(t.dataRequests).values({ id, kind: "copie", requestedBy: moi, studentId: eleveId, dueAt: sql`now() + interval '30 days'` });
  return id;
}

/**
 * Ouvre la copie et écrit au parent. Aucun fichier n'est gardé : il se fabrique à la lecture, sous l'identité du parent.
 * Le courriel ne contient ni prénom ni pièce jointe, seulement l'adresse de la page, qui demande la connexion.
 */
export async function ouvrirCopie(demandeId: string): Promise<void> {
  const [d] = await avecSysteme("copie des données d'un élève", (tx) =>
    tx.execute<{ courriel: string; eleve: string }>(sql`
      with d as (update data_requests set status = 'faite', done_at = now() where id = ${demandeId}::uuid and kind = 'copie' and status = 'recue' returning requested_by, student_id)
      select u.email as courriel, d.student_id as eleve from d join users u on u.id = d.requested_by`),
  ).then((r) => r.rows);
  if (d) await ecrire("copiePrete", d.courriel, { jours: JOURS_COPIE, adresse: adressePage(`/famille/enfants/${d.eleve}/donnees/copie`) }, `copie-${demandeId}`);
}

const nomFeuille = createTranslator({ locale: "fr-CA", messages, namespace: "fam.FamCopie.feuilles" });
const instant = (d: Date | null) => (d ? new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Toronto", dateStyle: "short", timeStyle: "short" }).format(d) : "");

/** Tout ce que l'application garde sur cet enfant, sauf ses secrets de connexion et ce qui appartient à un autre. Lu avec les droits du parent. */
export async function rassemblerDonnees(tx: Tx, eleveId: string): Promise<Feuille[]> {
  const [profil] = await tx.select().from(t.students).where(eq(t.students.id, eleveId));
  if (!profil) return [];
  const classes = await tx.select({ nom: t.classes.name, annee: t.classes.schoolYear, depuis: t.enrollments.createdAt }).from(t.enrollments).innerJoin(t.classes, eq(t.classes.id, t.enrollments.classId)).where(eq(t.enrollments.studentId, eleveId));
  const titres = await titresJoues(tx, eleveId);
  const parties = await tx.select({ id: t.attempts.id, jeu: t.attempts.gameId, contexte: t.attempts.context, debut: t.attempts.startedAt, fin: t.attempts.finishedAt, points: t.attempts.points, max: t.attempts.maxPoints, bonnes: t.attempts.firstTryCorrect, total: t.attempts.itemCount }).from(t.attempts).where(eq(t.attempts.studentId, eleveId)).orderBy(asc(t.attempts.startedAt));
  const gestes = await tx.select({ partie: t.attempts.startedAt, jeu: t.attempts.gameId, seq: t.attemptEvents.seq, question: t.gameItems.prompt, genre: t.attemptEvents.kind, juste: t.attemptEvents.correct, points: t.attemptEvents.points }).from(t.attemptEvents).innerJoin(t.attempts, eq(t.attempts.id, t.attemptEvents.attemptId)).leftJoin(t.gameItems, eq(t.gameItems.id, t.attemptEvents.gameItemId)).where(eq(t.attempts.studentId, eleveId)).orderBy(asc(t.attempts.startedAt), asc(t.attemptEvents.seq)).limit(100_000);
  const notions = await tx.select({ nom: t.skills.name, taux: t.skillProgress.percent, classe: t.skillProgress.classId, erreur: t.skillProgress.frequentError, exemple: t.skillProgress.errorExample, le: t.skillProgress.updatedAt }).from(t.skillProgress).innerJoin(t.skills, eq(t.skills.slug, t.skillProgress.skillSlug)).where(eq(t.skillProgress.studentId, eleveId)).orderBy(asc(t.skills.position));
  const temps = await tx.select().from(t.playTime).where(eq(t.playTime.studentId, eleveId)).orderBy(asc(t.playTime.day));
  const textes = await tx.select({ titre: t.assignments.title, version: t.submissions.version, texte: t.submissions.body, le: t.submissions.submittedAt, reponse: t.feedback.message }).from(t.submissions).leftJoin(t.assignments, eq(t.assignments.id, t.submissions.assignmentId)).leftJoin(t.feedback, eq(t.feedback.submissionId, t.submissions.id)).where(eq(t.submissions.studentId, eleveId)).orderBy(asc(t.submissions.submittedAt));
  const accords = await tx.select({ portee: t.consents.scope, oui: t.consents.granted, nom: t.consents.signerName, le: t.consents.signedAt, version: t.consentVersions.version, textes: t.consentVersions.texts, classe: t.classes.name }).from(t.consents).innerJoin(t.consentVersions, eq(t.consentVersions.id, t.consents.versionId)).leftJoin(t.consentRequests, eq(t.consentRequests.id, t.consents.requestId)).leftJoin(t.classes, eq(t.classes.id, t.consentRequests.classId)).where(eq(t.consents.studentId, eleveId)).orderBy(asc(t.consents.signedAt), asc(t.consents.id));
  const bilans = await tx.select().from(t.weeklyReports).where(eq(t.weeklyReports.studentId, eleveId)).orderBy(asc(t.weeklyReports.weekStart));
  const badges = await tx.select({ cle: t.studentBadges.badgeSlug, le: t.studentBadges.earnedAt }).from(t.studentBadges).where(eq(t.studentBadges.studentId, eleveId));
  const [briques] = await tx.select({ n: sql<number>`coalesce(sum(${t.brickLedger.delta}), 0)::int` }).from(t.brickLedger).where(eq(t.brickLedger.studentId, eleveId));
  const [l] = await tx.select().from(t.playLimits).where(eq(t.playLimits.studentId, eleveId));
  return [
    {
      nom: nomFeuille("profil"),
      lignes: [
        ["Renseignement", "Valeur"],
        ["Prénom", profil.firstName],
        ["Initiale du nom", profil.lastInitial],
        ["Année scolaire", profil.grade],
        ["Pseudo", profil.pseudo],
        ["Compte créé le", instant(profil.createdAt)],
        ["Dernière activité", instant(profil.lastActiveAt)],
        ...classes.map((c) => ["Classe", `${c.nom}, ${c.annee}, depuis le ${instant(c.depuis)}`]),
        ["Briques", briques?.n ?? 0],
        ...badges.map((b) => ["Badge", `${b.cle}, ${instant(b.le)}`]),
        ...(l ? [["Temps par jour d'école, en minutes", l.schoolDayMinutes], ["Temps par fin de semaine, en minutes", l.weekendMinutes], ["Pas avant", l.notBefore], ["Pas après", l.notAfter]] : []),
      ],
    },
    { nom: nomFeuille("parties"), lignes: [["Début", "Fin", "Jeu", "Où", "Points", "Points possibles", "Réussies du premier coup", "Questions"], ...parties.map((p) => [instant(p.debut), instant(p.fin), titres.get(p.jeu) ?? "", p.contexte, p.points, p.max, p.bonnes, p.total])] },
    { nom: nomFeuille("reponses"), lignes: [["Partie du", "Jeu", "Ordre", "Question", "Geste", "Juste", "Points"], ...gestes.map((g) => [instant(g.partie), titres.get(g.jeu) ?? "", g.seq, g.question, g.genre, g.juste === null ? "" : g.juste ? "oui" : "non", g.points])] },
    { nom: nomFeuille("notions"), lignes: [["Notion", "Réussite en %", "Où", "Erreur fréquente", "Exemple", "Mis à jour"], ...notions.map((n) => [n.nom, n.taux, n.classe ? "classe" : "maison", n.erreur, n.exemple, instant(n.le)])] },
    { nom: nomFeuille("temps"), lignes: [["Jour", "Où", "Activité", "Minutes"], ...temps.map((x) => [x.day, x.classId ? "classe" : "maison", x.activity === "jeu" ? "jeu" : "leçon", x.minutes])] },
    { nom: nomFeuille("textes"), lignes: [["Rendu le", "Titre", "Version", "Texte", "Réponse de l'enseignant"], ...textes.map((x) => [instant(x.le), x.titre, x.version, x.texte, x.reponse])] },
    { nom: nomFeuille("bilans"), lignes: [["Semaine du", "Ce qui va bien", "Ce qui résiste", "À faire ensemble", "Défis faits", "Défis donnés"], ...bilans.map((b) => [b.weekStart, b.goodDetail, b.hardDetail, b.familyActivity, b.challengesDone, b.challengesTotal])] },
    { nom: nomFeuille("accords"), lignes: [["Date", "Point", "Réponse", "Signé par", "Version du texte", "Texte exact"], ...accords.map((a) => [instant(a.le), a.portee, a.oui ? "accepté" : "refusé", a.nom, a.version, texteAccord(a.textes[a.portee], a.classe)])] },
  ];
}

// ---------------------------------------------------------------- Suppression

/**
 * Ferme le compte de l'enfant tout de suite, puis l'efface dans les 30 jours (`effacerEcheances`, chaque nuit).
 * Tout se passe dans la même transaction : pas de fermeture à moitié.
 */
export async function demanderSuppression(tx: Tx, parent: Adulte, eleveId: string): Promise<Date> {
  await changerAccord(tx, parent, eleveId, "compte", false);
  const r = await tx.execute<{ fin: string | Date }>(sql`update students set erase_by = now() + interval '30 days', updated_at = now() where id = ${eleveId}::uuid returning erase_by as fin`);
  const fin = r.rows[0]?.fin;
  if (!fin) throw new Error("Aucun élève à fermer");
  await tx.insert(t.dataRequests).values({ kind: "suppression", requestedBy: parent.userId, studentId: eleveId, dueAt: sql`now() + interval '30 days'` });
  return new Date(fin);
}
/** Ce que le parent ne peut pas écrire lui-même : la place dans la classe et la demande d'accord encore ouverte. */
export async function apresSuppression(parent: Adulte, eleveId: string, fin: Date): Promise<void> {
  await avecSysteme("fermeture du compte d'un élève", async (tx) => {
    await tx.execute(sql`update enrollments set left_at = now() where student_id = ${eleveId}::uuid and left_at is null`);
    await tx.execute(sql`update consent_requests set status = 'annulee', parent_email = null where student_id = ${eleveId}::uuid and status = 'envoyee'`);
    await tx.execute(sql`update invitations set status = 'annulee' where student_id = ${eleveId}::uuid and status = 'envoyee'`);
  });
  await ecrire("eleveSupprime", parent.courriel, { date: dateLongue(fin), adresse: adressePage("/contact") }, `eleve-ferme-${eleveId}`);
}

/** Chaque nuit : les effacements promis, les lignes d'import, et les copies qu'un arrêt aurait laissées en route. */
export async function effacerEcheances(): Promise<{ eleves: number; retards: number; imports: number; copies: number }> {
  // La date promise est passée, ou douze mois sans activité. Un élève à la fois : un fichier qui résiste garde cet élève pour la nuit suivante, pas les autres.
  const dus = await avecSysteme("élèves à effacer", async (tx) => (await tx.execute<{ id: string }>(sql`select x as id from app.eleves_a_effacer(500) x`)).rows);
  let [eleves, retards] = [0, 0];
  for (const { id } of dus) {
    try {
      await effacerFichiersEleve(id);
      const fait = await avecSysteme("effacement d'un élève", async (tx) => {
        await tx.execute(sql`update data_requests set status = 'faite', done_at = now() where student_id = ${id}::uuid and kind = 'suppression' and status in ('recue', 'en_cours')`);
        return (await tx.execute<{ ok: boolean }>(sql`select app.effacer_eleve(${id}::uuid) as ok`)).rows[0]?.ok;
      });
      if (fait) eleves++;
    } catch {
      retards++;
    }
  }
  if (retards) console.error(`Effacement en retard : ${retards} élèves`);
  const r = await avecSysteme("imports et copies de la nuit", async (tx) => ({
    imports: (await tx.delete(t.imports).where(lte(t.imports.eraseAt, sql`now()`)).returning({ id: t.imports.id })).length,
    copies: await tx.select({ id: t.dataRequests.id }).from(t.dataRequests).where(and(eq(t.dataRequests.kind, "copie"), eq(t.dataRequests.status, "recue"), gt(t.dataRequests.dueAt, sql`now()`))).limit(200),
  }));
  for (const c of r.copies) await ouvrirCopie(c.id);
  return { eleves, retards, imports: r.imports, copies: r.copies.length };
}
