import "server-only";
import { and, asc, desc, eq, exists, gt, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import type { DefiVue } from "@/ecrans/prof-a/PrfDefi/PrfDefi";
import type { DefiDonne } from "@/ecrans/prof-a/PrfDefiOk/PrfDefiOk";
import type { Defis } from "@/ecrans/prof-a/PrfDefis/PrfDefis";
import type { Resultats } from "@/ecrans/prof-a/PrfResultats/PrfResultats";
import { ajouterJours, aToronto, echeance, ecrireJour, ecrireMoment, heureCourte, jourCourt, jourIso, jourMois, jourNomme, jourSemaine, lundiDe } from "@/i18n/dates-prof";
import { initiales } from "@/i18n/initiales";
import { messages } from "@/messages";
import { avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import { modeleActif } from "@/server/modeles";
import { elevesSousMoitie } from "./classes";
import { avancements, choisir, complet, courte, elevesDe, etatReel, travauxEnAttente, type EtatDefi, type MaClasse, type Qui } from "./commun";

const avis = createTranslator({ locale: "fr-CA", messages, namespace: "prof-a.avis" });

// ---------------------------------------------------------------- Jeux prêts

/** Une partie d'élève demande une version relue par une personne. */
const versionValidee = (tx: Tx) => exists(tx.select({ n: sql`1` }).from(t.gameVersions).where(and(eq(t.gameVersions.gameId, t.games.id), isNotNull(t.gameVersions.validatedAt))));
const relu = (tx: Tx) => and(eq(t.games.status, "pret"), isNull(t.games.deletedAt), versionValidee(tx));
const pret = (tx: Tx) => and(relu(tx), modeleActif(tx));

export interface Jeu {
  id: string;
  nom: string;
  titre: string;
  minutes: number;
  notion: string | null;
}
/**
 * Mes jeux d'abord, les plus récents en tête, puis ceux d'Architect. `titre` : celui du dernier défi donné avec ce jeu.
 * `garde` : le jeu d'un défi déjà donné. Il reste dans la liste même si son modèle est retiré : les dates du défi se changent encore.
 */
export async function jeuxPrets(tx: Tx, qui: Qui, annee: number | null, aussi?: string, garde?: string | null): Promise<Jeu[]> {
  const l = await tx
    .select({
      id: t.games.id,
      nom: t.games.title,
      minutes: t.games.minutes,
      notion: t.games.skillSlug,
      titre: sql<string | null>`(select a.title from ${t.assignments} a where a.game_id = ${complet(t.games.id)} and a.created_by = ${qui.userId} and a.deleted_at is null and a.kind = 'defi' order by a.created_at desc, a.id desc limit 1)`,
    })
    .from(t.games)
    .where(and(garde ? or(pret(tx), and(relu(tx), eq(t.games.id, garde))) : pret(tx), or(eq(t.games.ownerId, qui.userId), aussi ? eq(t.games.id, aussi) : undefined, and(isNull(t.games.ownerId), annee ? or(isNull(t.games.grade), eq(t.games.grade, annee)) : undefined))))
    .orderBy(sql`${t.games.ownerId} is null`, desc(t.games.updatedAt), asc(t.games.title))
    .limit(150);
  return l.map((j) => ({ ...j, titre: j.titre ?? j.nom, minutes: j.minutes ?? 0 }));
}

// ---------------------------------------------------------------- Liste

const SANS = { faits: 0, total: 0 };
export async function listeDefis(tx: Tx, qui: Qui, classes: readonly MaClasse[], maintenant: Date): Promise<Defis> {
  const ids = classes.map((c) => c.id);
  const nom = new Map(classes.map((c) => [c.id, c.nom]));
  if (!ids.length) return { enCours: [], programmes: [], termines: [], tournois: [] };
  const l = await tx
    .select({ id: t.assignments.id, classe: t.assignments.classId, titre: t.assignments.title, genre: t.assignments.kind, status: t.assignments.status, opensAt: t.assignments.opensAt, dueAt: t.assignments.dueAt, updatedAt: t.assignments.updatedAt })
    .from(t.assignments)
    .where(and(inArray(t.assignments.classId, ids), isNull(t.assignments.deletedAt), isNull(t.assignments.sequenceTitle)))
    .orderBy(desc(t.assignments.opensAt), desc(t.assignments.id))
    .limit(300);
  const par = (e: (x: EtatDefi) => boolean) => l.filter((a) => e(etatReel(a, maintenant)));
  const [ouverts, venir, finis] = [par((e) => e === "ouvert"), par((e) => e === "programme" || e === "brouillon"), par((e) => e === "termine")];
  const faits = await avancements(tx, ouverts.map((a) => a.id));
  const travaux = l.some((a) => a.genre === "texte") ? await travauxEnAttente(tx, qui) : [];
  const travail = (a: { id: string }) => travaux.find((w) => w.defi === a.id)?.id ?? null;
  const notes = await reussites(tx, finis.map((a) => a.id));
  const tournois = await tx
    .select({ id: t.tournaments.id, titre: t.tournaments.name, classe: t.tournaments.classId, debut: t.tournaments.startsAt, fin: t.tournaments.endsAt, participants: sql<number>`(select count(*)::int from ${t.tournamentEntries} e join ${t.leagues} g on g.id = e.league_id where g.tournament_id = ${complet(t.tournaments.id)})` })
    .from(t.tournaments)
    .where(and(inArray(t.tournaments.classId, ids), sql`${t.tournaments.status} <> 'brouillon'`))
    .orderBy(desc(t.tournaments.startsAt))
    .limit(20);
  const commun = (a: (typeof l)[number]) => ({ id: a.id, titre: a.titre, classe: nom.get(a.classe) ?? "" });
  return {
    enCours: ouverts.map((a) => ({ ...commun(a), rendre: a.dueAt && echeance(a.dueAt, maintenant), ...(faits.get(a.id) ?? SANS), travail: travail(a) })),
    programmes: venir.sort((a, b) => (a.opensAt?.getTime() ?? Infinity) - (b.opensAt?.getTime() ?? Infinity)).map((a) => ({ ...commun(a), ouvre: a.opensAt && jourMois(a.opensAt), rendre: a.dueAt && jourMois(a.dueAt) })),
    termines: finis
      .sort((a, b) => (b.dueAt ?? b.updatedAt).getTime() - (a.dueAt ?? a.updatedAt).getTime())
      .map((a) => ({ ...commun(a), fini: jourCourt(a.dueAt ?? a.updatedAt), moyenne: moyenne([...(notes.get(a.id)?.values() ?? [])].map((x) => x.reussite)), travail: travail(a) })),
    tournois: tournois.map((x) => ({ id: x.id, titre: x.titre, classe: nom.get(x.classe ?? "") ?? "", debut: jourMois(x.debut), fin: jourMois(x.fin), participants: x.participants })),
  };
}

const moyenne = (l: readonly number[]): number | null => (l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null);

interface Reussite {
  /** En pour cent, sans arrondi. */
  reussite: number;
  secondes: number | null;
  premiere: string;
}
/** Meilleure partie finie de chaque élève : part de réponses justes du premier coup. Sans l'accord de partage, la base ne rend rien. */
export async function reussites(tx: Tx, defis: readonly string[]): Promise<Map<string, Map<string, Reussite>>> {
  const sortie = new Map<string, Map<string, Reussite>>();
  if (!defis.length) return sortie;
  const l = await tx
    .select({ id: t.attempts.id, defi: t.attempts.assignmentId, eleve: t.attempts.studentId, justes: t.attempts.firstTryCorrect, items: t.attempts.itemCount, secondes: t.attempts.durationSeconds })
    .from(t.attempts)
    .innerJoin(t.enrollments, and(eq(t.enrollments.classId, t.attempts.classId), eq(t.enrollments.studentId, t.attempts.studentId), isNull(t.enrollments.leftAt)))
    .where(and(inArray(t.attempts.assignmentId, [...defis]), eq(t.attempts.context, "classe"), eq(t.attempts.status, "terminee"), sql`${t.attempts.checkStatus} <> 'refuse'`))
    .orderBy(asc(t.attempts.finishedAt), asc(t.attempts.id));
  for (const a of l) {
    if (!a.defi || !a.items) continue;
    const eleves = sortie.get(a.defi) ?? new Map<string, Reussite>();
    sortie.set(a.defi, eleves);
    const reussite = (a.justes / a.items) * 100;
    const avant = eleves.get(a.eleve);
    if (!avant) eleves.set(a.eleve, { reussite, secondes: a.secondes, premiere: a.id });
    else if (reussite > avant.reussite) eleves.set(a.eleve, { ...avant, reussite, secondes: a.secondes });
  }
  return sortie;
}

// ---------------------------------------------------------------- Donner

export interface Recherche {
  classe?: string;
  jeu?: string;
  eleve?: string;
  notion?: string;
  groupe?: string;
  aider?: string;
  defi?: string;
}
/** Le lundi qui vient, et son vendredi à 16 h. */
export function semaineProchaine(maintenant: Date): { ouvre: Date; rendre: Date } {
  const lundi = ajouterJours(lundiDe(jourIso(maintenant)), 7);
  return { ouvre: aToronto(lundi, 8), rendre: aToronto(ajouterJours(lundi, 4), 16) };
}

export async function formulaireDefi(tx: Tx, qui: Qui, classes: readonly MaClasse[], r: Recherche, maintenant: Date): Promise<DefiVue | null> {
  const [defi] = r.defi ? await tx.select().from(t.assignments).where(and(eq(t.assignments.id, r.defi), inArray(t.assignments.classId, classes.map((c) => c.id)), isNull(t.assignments.deletedAt), sql`${t.assignments.kind} <> 'texte'`)) : [];
  if (r.defi && !defi) return null;
  const classe = choisir(classes, defi?.classId ?? r.classe);
  if (!classe) return null;
  const eleves = await elevesDe(tx, classe.id);
  const jeux = await jeuxPrets(tx, qui, classe.annee, defi?.gameId ?? r.jeu, defi?.gameId);
  const membres = await tx
    .select({ id: t.classGroups.id, nom: t.classGroups.name, eleve: t.classGroupMembers.studentId })
    .from(t.classGroups)
    .innerJoin(t.classGroupMembers, eq(t.classGroupMembers.groupId, t.classGroups.id))
    .innerJoin(t.enrollments, and(eq(t.enrollments.classId, t.classGroups.classId), eq(t.enrollments.studentId, t.classGroupMembers.studentId), isNull(t.enrollments.leftAt)))
    .where(eq(t.classGroups.classId, classe.id))
    .orderBy(asc(t.classGroups.createdAt), asc(t.classGroups.id));
  const groupes = [...Map.groupBy(membres, (m) => m.id).values()].map((l) => ({ id: l[0]!.id, nom: l[0]!.nom, nombre: l.length }));
  const lecons = await tx.select({ id: t.lessons.id, titre: t.lessons.title }).from(t.lessons).where(and(eq(t.lessons.classId, classe.id), inArray(t.lessons.status, ["visible", "programmee"]))).orderBy(desc(t.lessons.visibleAt), asc(t.lessons.title));
  const base = { classes: classes.map(courte), classe: { id: classe.id, nom: classe.nom, nombre: eleves.length, eleves: eleves.map(({ id, nom }) => ({ id, nom })) }, groupes, lecons, jeux: jeux.map(({ id, nom, titre, minutes }) => ({ id, nom, titre, minutes })), maintenant: maintenant.toISOString() };
  if (defi) {
    const cibles = await tx.select({ id: t.assignmentTargets.studentId }).from(t.assignmentTargets).where(eq(t.assignmentTargets.assignmentId, defi.id));
    const propose = semaineProchaine(maintenant);
    return {
      ...base,
      jeux: base.jeux.map((j) => (j.id === defi.gameId ? { ...j, titre: defi.title } : j)),
      depart: {
        jeu: defi.gameId ?? "",
        pour: defi.audience,
        groupe: defi.groupId ?? "",
        eleves: cibles.map((c) => c.id),
        ouvre: ecrireDebut(defi.opensAt ?? propose.ouvre),
        rendre: defi.dueAt ? ecrireMoment(defi.dueAt) : "",
        troisEssais: defi.maxAttempts !== null,
        lecon: defi.showLessonFirst && lecons.some((l) => l.id === defi.lessonId) ? defi.lessonId : null,
        rappel: defi.remindDayBefore,
      },
      defi: { id: defi.id, ouvert: etatReel(defi, maintenant) === "ouvert" || etatReel(defi, maintenant) === "termine" },
    };
  }
  // « Donner un jeu plus simple » : les élèves sous 50 % de ce défi.
  const aider = r.aider ? await aideDe(tx, classe.id, r.aider) : null;
  const notion = r.notion ?? aider?.notion ?? undefined;
  const choisis = r.eleve && eleves.some((e) => e.id === r.eleve) ? [r.eleve] : (aider?.eleves ?? []);
  const jeu = jeux.find((j) => j.id === r.jeu) ?? jeux.find((j) => notion && j.notion === notion && j.id !== aider?.jeu) ?? jeux.find((j) => j.id !== aider?.jeu) ?? jeux[0];
  const dates = semaineProchaine(maintenant);
  return {
    ...base,
    depart: {
      jeu: jeu?.id ?? "",
      pour: choisis.length ? "eleves" : r.groupe && groupes.some((g) => g.id === r.groupe) ? "groupe" : "classe",
      groupe: groupes.find((g) => g.id === r.groupe)?.id ?? groupes[0]?.id ?? "",
      eleves: choisis,
      ouvre: ecrireJour(dates.ouvre),
      rendre: ecrireMoment(dates.rendre),
      troisEssais: true,
      lecon: lecons[0]?.id ?? null,
      rappel: true,
    },
  };
}
/** L'heure d'ouverture ne s'écrit que si ce n'est pas 8 h, l'heure de départ de la classe. */
const ecrireDebut = (d: Date) => (heureCourte(d) === "8 h" ? ecrireJour(d) : ecrireMoment(d));

async function aideDe(tx: Tx, classe: string, defi: string) {
  const [a] = await tx.select({ jeu: t.assignments.gameId, notion: t.games.skillSlug }).from(t.assignments).leftJoin(t.games, eq(t.games.id, t.assignments.gameId)).where(and(eq(t.assignments.id, defi), eq(t.assignments.classId, classe)));
  if (!a) return null;
  const notes = (await reussites(tx, [defi])).get(defi) ?? new Map<string, Reussite>();
  return { ...a, eleves: [...notes].filter(([, n]) => n.reussite < 50).map(([id]) => id) };
}

export interface DefiVoulu {
  classe: string;
  jeu: string;
  pour: "classe" | "groupe" | "eleves";
  groupe: string | null;
  eleves: string[];
  ouvre: Date;
  rendre: Date | null;
  troisEssais: boolean;
  lecon: string | null;
  rappel: boolean;
}
export type Faux = { etat: "faux"; champs: Record<string, string> };
const faux = (champ: string, message: string): Faux => ({ etat: "faux", champs: { [champ]: message } });

/** Notifications dans l'espace élève. Aucun courriel : un élève n'en a pas. */
export async function prevenir(tx: Tx, eleves: readonly string[], n: { cle: keyof (typeof messages)["prof-a"]["avis"]; titre: string; genre: "defi" | "correction"; ecran: "ElvDefi" | "ElvRendu"; cible: string; dedupe: string }): Promise<void> {
  if (!eleves.length) return;
  await tx
    .insert(t.notifications)
    .values(eleves.map((studentId) => ({ studentId, kind: n.genre, title: avis(n.cle, { titre: n.titre }), screen: n.ecran, targetId: n.cible, dedupeKey: `${n.dedupe}:${studentId}` })))
    // Sans cible : la nommer demanderait le droit de lire les notifications de l'élève, que l'enseignant n'a pas.
    .onConflictDoNothing();
}

async function elevesVises(tx: Tx, v: DefiVoulu): Promise<string[] | Faux> {
  const presents = (await elevesDe(tx, v.classe)).map((e) => e.id);
  if (v.pour === "classe") return presents.length ? presents : faux("eleves", "erreurEleves");
  if (v.pour === "eleves") {
    const bons = presents.filter((id) => v.eleves.includes(id));
    return bons.length && bons.length === new Set(v.eleves).size ? bons : faux("eleves", "erreurEleves");
  }
  const membres = v.groupe ? await tx.select({ id: t.classGroupMembers.studentId }).from(t.classGroupMembers).where(and(eq(t.classGroupMembers.groupId, v.groupe), eq(t.classGroupMembers.classId, v.classe))) : [];
  const bons = presents.filter((id) => membres.some((m) => m.id === id));
  return bons.length ? bons : faux("groupe", "erreurGroupe");
}
const jeuPret = async (tx: Tx, id: string) => (await tx.select({ id: t.games.id, titre: t.games.title }).from(t.games).where(and(eq(t.games.id, id), pret(tx))))[0];
const leconDe = async (tx: Tx, classe: string, id: string | null) => (id ? ((await tx.select({ id: t.lessons.id }).from(t.lessons).where(and(eq(t.lessons.id, id), eq(t.lessons.classId, classe))))[0]?.id ?? null) : null);

/** Ouvre tout de suite, ou à la date choisie. Les essais, les dates et les élèves visés sont tenus par la base. */
export async function donner(tx: Tx, qui: Qui, v: DefiVoulu, maintenant: Date): Promise<{ etat: "donne"; id: string } | Faux> {
  const jeu = await jeuPret(tx, v.jeu);
  if (!jeu) return faux("jeu", "erreurJeu");
  const eleves = await elevesVises(tx, v);
  if (!Array.isArray(eleves)) return eleves;
  const titre = (await jeuxPrets(tx, qui, null, v.jeu)).find((j) => j.id === v.jeu)?.titre ?? jeu.titre;
  const lecon = await leconDe(tx, v.classe, v.lecon);
  const id = uuidV7();
  const ouvert = v.ouvre <= maintenant;
  await tx.insert(t.assignments).values({
    id,
    classId: v.classe,
    createdBy: qui.userId,
    kind: "defi",
    title: titre,
    gameId: jeu.id,
    lessonId: lecon,
    groupId: v.pour === "groupe" ? v.groupe : null,
    audience: v.pour,
    status: ouvert ? "ouvert" : "programme",
    opensAt: v.ouvre,
    dueAt: v.rendre,
    maxAttempts: v.troisEssais ? 3 : null,
    showLessonFirst: lecon !== null,
    remindDayBefore: v.rappel,
  });
  await tx.insert(t.assignmentTargets).values(eleves.map((studentId) => ({ assignmentId: id, classId: v.classe, studentId })));
  if (ouvert) await prevenir(tx, eleves, { cle: "nouveau", titre, genre: "defi", ecran: "ElvDefi", cible: id, dedupe: `defi:${id}` });
  return { etat: "donne", id };
}

/** Un défi déjà ouvert garde son jeu, son ouverture et ses élèves : des parties en dépendent. */
export async function modifier(tx: Tx, qui: Qui, id: string, v: DefiVoulu, maintenant: Date): Promise<{ etat: "donne"; id: string } | Faux> {
  const [a] = await tx.select().from(t.assignments).where(and(eq(t.assignments.id, id), eq(t.assignments.classId, v.classe), isNull(t.assignments.deletedAt), sql`${t.assignments.kind} <> 'texte'`)).for("update");
  if (!a) return faux("jeu", "erreurJeu");
  const lecon = await leconDe(tx, v.classe, v.lecon);
  // Un quiz à un seul essai reste à un seul essai.
  const commun = { dueAt: v.rendre, maxAttempts: v.troisEssais ? (a.maxAttempts ?? 3) : null, lessonId: lecon, showLessonFirst: lecon !== null, remindDayBefore: v.rappel };
  const etat = etatReel(a, maintenant);
  if (etat === "ouvert" || etat === "termine") {
    if (v.rendre && a.opensAt && v.rendre <= a.opensAt) return faux("rendre", "erreurOrdre");
    await tx.update(t.assignments).set({ ...commun, status: "ouvert" }).where(eq(t.assignments.id, id));
    return { etat: "donne", id };
  }
  const jeu = await jeuPret(tx, v.jeu);
  if (!jeu) return faux("jeu", "erreurJeu");
  const eleves = await elevesVises(tx, v);
  if (!Array.isArray(eleves)) return eleves;
  const ouvert = v.ouvre <= maintenant;
  const titre = jeu.id === a.gameId ? a.title : jeu.titre;
  await tx.update(t.assignments).set({ ...commun, title: titre, gameId: jeu.id, groupId: v.pour === "groupe" ? v.groupe : null, audience: v.pour, opensAt: v.ouvre, status: ouvert ? "ouvert" : "programme" }).where(eq(t.assignments.id, id));
  await tx.delete(t.assignmentTargets).where(eq(t.assignmentTargets.assignmentId, id));
  await tx.insert(t.assignmentTargets).values(eleves.map((studentId) => ({ assignmentId: id, classId: v.classe, studentId })));
  if (ouvert) await prevenir(tx, eleves, { cle: "nouveau", titre, genre: "defi", ecran: "ElvDefi", cible: id, dedupe: `defi:${id}` });
  return { etat: "donne", id };
}

export async function supprimer(tx: Tx, id: string): Promise<void> {
  await tx.update(t.assignments).set({ deletedAt: new Date() }).where(and(eq(t.assignments.id, id), isNull(t.assignments.deletedAt)));
}
/** « Annuler » : pendant dix minutes, le temps qu'une page lente réponde. */
export async function restaurer(tx: Tx, id: string): Promise<boolean> {
  const l = await tx.update(t.assignments).set({ deletedAt: null }).where(and(eq(t.assignments.id, id), gt(t.assignments.deletedAt, new Date(Date.now() - 600_000)))).returning({ id: t.assignments.id });
  return l.length > 0;
}
export async function supprimeRecemment(tx: Tx, id: string, classes: readonly MaClasse[]): Promise<string | null> {
  if (!classes.length) return null;
  const l = await tx.select({ titre: t.assignments.title }).from(t.assignments).where(and(eq(t.assignments.id, id), inArray(t.assignments.classId, classes.map((c) => c.id)), gt(t.assignments.deletedAt, new Date(Date.now() - 600_000))));
  return l[0]?.titre ?? null;
}

export async function defiDonne(tx: Tx, id: string, maintenant: Date): Promise<DefiDonne | null> {
  const [a] = await tx.select({ id: t.assignments.id, jeu: t.assignments.gameId, titre: t.assignments.title, opensAt: t.assignments.opensAt, dueAt: t.assignments.dueAt }).from(t.assignments).where(eq(t.assignments.id, id));
  if (!a?.jeu) return null;
  const n = (await avancements(tx, [id])).get(id)?.total ?? 0;
  return { id: a.id, jeu: a.jeu, titre: a.titre, eleves: n, ouvre: a.opensAt && a.opensAt > maintenant ? jourMois(a.opensAt) : null, rendre: a.dueAt && `${jourNomme(a.dueAt)}, ${heureCourte(a.dueAt)}` };
}

// ---------------------------------------------------------------- Un geste : le jeu adapté

/** Un jeu prêt sur cette notion : le mien d'abord, puis celui d'Architect, de l'année de la classe si possible. */
export async function jeuSur(tx: Tx, qui: Qui, notion: string, annee: number | null): Promise<{ id: string; titre: string } | undefined> {
  const l = await tx
    .select({ id: t.games.id, titre: t.games.title })
    .from(t.games)
    .where(and(pret(tx), eq(t.games.skillSlug, notion), or(eq(t.games.ownerId, qui.userId), isNull(t.games.ownerId))))
    .orderBy(sql`${t.games.ownerId} is null`, annee ? sql`${t.games.grade} is distinct from ${annee}` : sql`1`, desc(t.games.updatedAt), asc(t.games.id))
    .limit(1);
  return l[0];
}
/** Vendredi 16 h, au moins deux jours plus tard. */
export function finAdaptee(maintenant: Date): Date {
  let jour = ajouterJours(jourIso(maintenant), 2);
  while (jourSemaine(jour) !== 5) jour = ajouterJours(jour, 1);
  return aToronto(jour, 16);
}

export type Adapte = { etat: "donne" | "deja"; defi: string; titre: string; eleves: number } | { etat: "sans_jeu" };
export async function donnerAdapte(tx: Tx, qui: Qui, classe: { id: string; annee: number | null }, notion: string, eleve: string | null, maintenant: Date): Promise<Adapte> {
  // Deux clics de suite donnent un seul défi.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`adapte:${classe.id}`}, 0))`);
  const jeu = await jeuSur(tx, qui, notion, classe.annee);
  if (!jeu) return { etat: "sans_jeu" };
  const eleves = eleve ? (await elevesDe(tx, classe.id)).filter((e) => e.id === eleve).map((e) => e.id) : await elevesSousMoitie(tx, classe.id, notion);
  if (!eleves.length) return { etat: "sans_jeu" };
  const enCours = await tx
    .select({ id: t.assignments.id, titre: t.assignments.title, eleves: sql<string[]>`array(select x.student_id::text from ${t.assignmentTargets} x where x.assignment_id = ${complet(t.assignments.id)})` })
    .from(t.assignments)
    .where(and(eq(t.assignments.classId, classe.id), eq(t.assignments.gameId, jeu.id), eq(t.assignments.createdBy, qui.userId), eq(t.assignments.audience, "eleves"), eq(t.assignments.status, "ouvert"), isNull(t.assignments.deletedAt), gt(t.assignments.dueAt, maintenant)));
  const deja = enCours.find((a) => eleves.every((id) => a.eleves.includes(id)));
  if (deja) return { etat: "deja", defi: deja.id, titre: deja.titre, eleves: eleves.length };
  const id = uuidV7();
  await tx.insert(t.assignments).values({ id, classId: classe.id, createdBy: qui.userId, kind: "defi", title: jeu.titre, gameId: jeu.id, audience: "eleves", status: "ouvert", opensAt: maintenant, dueAt: finAdaptee(maintenant), maxAttempts: 3, showLessonFirst: false, remindDayBefore: true });
  await tx.insert(t.assignmentTargets).values(eleves.map((studentId) => ({ assignmentId: id, classId: classe.id, studentId })));
  await prevenir(tx, eleves, { cle: "nouveau", titre: jeu.titre, genre: "defi", ecran: "ElvDefi", cible: id, dedupe: `defi:${id}` });
  return { etat: "donne", defi: id, titre: jeu.titre, eleves: eleves.length };
}

// ---------------------------------------------------------------- Résultats

export async function resultats(tx: Tx, qui: Qui, id: string, maintenant: Date): Promise<Resultats | null> {
  const [a] = await tx
    .select({ id: t.assignments.id, titre: t.assignments.title, genre: t.assignments.kind, classe: { id: t.classes.id, nom: t.classes.name }, status: t.assignments.status, opensAt: t.assignments.opensAt, dueAt: t.assignments.dueAt })
    .from(t.assignments)
    .innerJoin(t.classes, eq(t.classes.id, t.assignments.classId))
    .where(eq(t.assignments.id, id));
  if (!a) return null;
  const { faits, total } = (await avancements(tx, [id])).get(id) ?? SANS;
  const notes = (await reussites(tx, [id])).get(id) ?? new Map<string, Reussite>();
  const eleves = await elevesDe(tx, a.classe.id);
  const faibles = [...notes].filter(([, n]) => n.reussite < 50).sort((x, y) => x[1].reussite - y[1].reussite);
  const secondes = [...notes.values()].flatMap((n) => (n.secondes === null ? [] : [n.secondes]));
  const { questions, idee } = await questionsRatees(tx, [...notes.values()].map((n) => n.premiere));
  const etat = etatReel(a, maintenant);
  const [auTableau] = await tx.select({ estimates: t.boardSessions.estimates }).from(t.boardSessions).where(and(eq(t.boardSessions.assignmentId, id), eq(t.boardSessions.hostId, qui.userId), isNotNull(t.boardSessions.finishedAt))).orderBy(desc(t.boardSessions.finishedAt)).limit(1);
  const attente = a.genre === "texte" ? await travauxEnAttente(tx, qui, id) : [];
  return {
    id: a.id,
    titre: a.titre,
    classe: a.classe,
    faits,
    total,
    moyenne: moyenne([...notes.values()].map((n) => n.reussite)),
    minutes: secondes.length ? Math.max(1, Math.round(secondes.reduce((x, y) => x + y, 0) / secondes.length / 60)) : null,
    sousMoitie: faibles.length,
    questions,
    idee,
    aAider: faibles.flatMap(([eleve]) => {
      const e = eleves.find((x) => x.id === eleve);
      return e ? [{ id: e.id, nom: e.nom, initiales: initiales(e.nom.replace(".", "")) }] : [];
    }),
    retard: etat === "ouvert" ? total - faits : 0,
    modifiable: a.genre !== "texte" && etat !== "termine",
    tableau: auTableau ? Object.entries(auTableau.estimates).map(([p, estimation]) => ({ position: Number(p), estimation })).sort((x, y) => x.position - y.position) : [],
    travaux: a.genre === "texte" ? { nombre: attente.length, premier: attente[0]?.id ?? null } : null,
  };
}

const texteReponse = (v: unknown): string => (typeof v === "string" ? v : Array.isArray(v) ? v.map(texteReponse).join(", ") : typeof v === "number" ? String(v) : v && typeof v === "object" ? Object.values(v).map(texteReponse).filter(Boolean).join(", ") : "").slice(0, 80);

/** Première partie de chaque élève : les deux questions les plus ratées, et la mieux comprise. */
async function questionsRatees(tx: Tx, parties: readonly string[]): Promise<Pick<Resultats, "questions" | "idee">> {
  if (!parties.length) return { questions: [], idee: null };
  const l = await tx
    .select({ id: t.gameItems.id, texte: t.gameItems.prompt, position: t.gameItems.position, conseil: t.gameItems.teacherTip, juste: t.attemptEvents.correct, reponse: t.attemptEvents.answer })
    .from(t.attemptEvents)
    .innerJoin(t.gameItems, eq(t.gameItems.id, t.attemptEvents.gameItemId))
    .where(and(inArray(t.attemptEvents.attemptId, [...parties]), eq(t.attemptEvents.kind, "reponse"), eq(t.attemptEvents.firstTry, true)));
  const bilan = [...Map.groupBy(l, (x) => x.id).values()]
    .map((r) => {
      const fautes = r.filter((x) => x.juste === false);
      const frequentes = [...Map.groupBy(fautes.map((x) => texteReponse(x.reponse)).filter(Boolean), (x) => x)].sort((a, b) => b[1].length - a[1].length)[0];
      return { ...r[0]!, taux: Math.round(((r.length - fautes.length) / r.length) * 100), fautes: fautes.length, frequente: frequentes && { reponse: frequentes[0].toLowerCase(), n: frequentes[1].length } };
    })
    .sort((a, b) => a.taux - b.taux || a.position - b.position);
  const montrees = bilan.length <= 3 ? bilan : [bilan[0]!, bilan[1]!, bilan.at(-1)!];
  return {
    questions: montrees.map((q) => ({
      id: q.id,
      texte: q.texte,
      juste: q.taux,
      detail: q.taux < 50 && q.frequente ? { cle: "ontMis", ...q.frequente } : q.taux < 90 && q.fautes ? { cle: "ontHesite", n: q.fautes } : { cle: "bienCompris" },
    })),
    idee: (bilan[0] && bilan[0].taux < 90 && bilan[0].conseil) || null,
  };
}

/** Un rappel par élève et par jour, dans son espace. */
export async function relancerDefi(tx: Tx, id: string, maintenant: Date): Promise<{ envoyes: number }> {
  const [a] = await tx.select({ titre: t.assignments.title, status: t.assignments.status, opensAt: t.assignments.opensAt, dueAt: t.assignments.dueAt }).from(t.assignments).where(eq(t.assignments.id, id));
  if (!a || etatReel(a, maintenant) !== "ouvert") return { envoyes: 0 };
  return { envoyes: await rappeler(tx, id, a.titre, maintenant) };
}
async function rappeler(tx: Tx, id: string, titre: string, maintenant: Date): Promise<number> {
  const jour = jourIso(maintenant);
  const l = await tx
    .update(t.assignmentTargets)
    .set({ remindedAt: maintenant })
    .where(and(eq(t.assignmentTargets.assignmentId, id), isNull(t.assignmentTargets.completedAt), or(isNull(t.assignmentTargets.remindedAt), lte(t.assignmentTargets.remindedAt, aToronto(jour, 0)))))
    .returning({ eleve: t.assignmentTargets.studentId });
  await prevenir(tx, l.map((x) => x.eleve), { cle: "rappel", titre, genre: "defi", ecran: "ElvDefi", cible: id, dedupe: `rappel:${id}:${jour}` });
  return l.length;
}

/** Tâche planifiée : ouvre, ferme, et rappelle la veille. Rejouée, elle ne refait rien. */
export const avancerDefis = (maintenant: Date) =>
  avecSysteme("ouverture et fin des défis", async (tx) => {
    const ouverts = await tx
      .update(t.assignments)
      .set({ status: "ouvert" })
      .where(and(eq(t.assignments.status, "programme"), isNull(t.assignments.deletedAt), lte(t.assignments.opensAt, maintenant)))
      .returning({ id: t.assignments.id, titre: t.assignments.title, fin: t.assignments.dueAt });
    for (const a of ouverts) {
      if (a.fin && a.fin <= maintenant) continue;
      const eleves = await tx.select({ id: t.assignmentTargets.studentId }).from(t.assignmentTargets).where(eq(t.assignmentTargets.assignmentId, a.id));
      await prevenir(tx, eleves.map((e) => e.id), { cle: "nouveau", titre: a.titre, genre: "defi", ecran: "ElvDefi", cible: a.id, dedupe: `defi:${a.id}` });
    }
    const finis = await tx.update(t.assignments).set({ status: "termine" }).where(and(eq(t.assignments.status, "ouvert"), lte(t.assignments.dueAt, maintenant))).returning({ id: t.assignments.id });
    // La veille : dès 15 h, après l'école.
    const demain = ajouterJours(jourIso(maintenant), 1);
    const veille = maintenant < aToronto(jourIso(maintenant), 15) ? [] : await tx.select({ id: t.assignments.id, titre: t.assignments.title }).from(t.assignments).where(and(eq(t.assignments.status, "ouvert"), eq(t.assignments.remindDayBefore, true), isNull(t.assignments.deletedAt), sql`(${t.assignments.dueAt} at time zone 'America/Toronto')::date = ${demain}::date`));
    let rappels = 0;
    for (const a of veille) rappels += await rappeler(tx, a.id, a.titre, maintenant);
    return { ouverts: ouverts.length, finis: finis.length, rappels };
  });
