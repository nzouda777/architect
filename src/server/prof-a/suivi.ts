import "server-only";
import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Fiche } from "@/ecrans/prof-a/PrfFiche/PrfFiche";
import type { EleveSuivi, SuiviVue } from "@/ecrans/prof-a/Suivi/Suivi";
import type { Notion } from "@/ecrans/prof-a/commun";
import { ajouterJours, derniereSemaine, jourIso, jourMois, jourMoisIso, joursEntre, lundiDe, moisIso, periode } from "@/i18n/dates-prof";
import { t, type Tx } from "@/server/db";
import { blocages, courte, elevesDe, etatReel, notions, type MaClasse, type Qui } from "./commun";

/** « aujourd'hui », « hier », « il y a 6 jours », « le 4 décembre ». */
function ilYa(d: Date, maintenant: Date): string {
  const n = Math.max(0, joursEntre(d, maintenant));
  return n === 0 ? "aujourd’hui" : n === 1 ? "hier" : n < 14 ? `il y a ${n} jours` : `le ${jourMois(d)}`;
}
const dernier = <T>(l: readonly T[], n: number) => l.slice(-n);

/** Tout vient de la classe : une partie ou des minutes faites à la maison ne sont ni lues ni comptées. */
export async function suivi(tx: Tx, classe: MaClasse, classes: readonly MaClasse[], maintenant: Date): Promise<SuiviVue> {
  const eleves = await elevesDe(tx, classe.id);
  const semaine = derniereSemaine(maintenant);
  const toutes = await notions(tx);
  const progres = await tx.select({ eleve: t.skillProgress.studentId, notion: t.skillProgress.skillSlug, percent: t.skillProgress.percent }).from(t.skillProgress).where(eq(t.skillProgress.classId, classe.id));
  const colonnes = toutes.filter((n) => progres.some((p) => p.notion === n.slug));
  const histoire = await tx.select({ eleve: t.skillHistory.studentId, percent: t.skillHistory.percent }).from(t.skillHistory).where(and(eq(t.skillHistory.classId, classe.id), isNull(t.skillHistory.skillSlug))).orderBy(asc(t.skillHistory.weekStart));
  const phrases = await tx.select({ eleve: t.studentInsights.studentId, texte: t.studentInsights.body }).from(t.studentInsights).where(eq(t.studentInsights.classId, classe.id));
  const parties = await tx
    .select({ eleve: t.attempts.studentId, titre: t.games.title, points: t.attempts.points, total: t.attempts.maxPoints, le: t.attempts.finishedAt })
    .from(t.attempts)
    .innerJoin(t.games, eq(t.games.id, t.attempts.gameId))
    .where(and(eq(t.attempts.classId, classe.id), eq(t.attempts.context, "classe"), eq(t.attempts.status, "terminee"), isNotNull(t.attempts.finishedAt)))
    .orderBy(desc(t.attempts.finishedAt), desc(t.attempts.id));
  const temps = await tx.select({ eleve: t.playTime.studentId, jour: t.playTime.day, minutes: t.playTime.minutes }).from(t.playTime).where(eq(t.playTime.classId, classe.id));
  const [frein] = await blocages(tx, [classe.id]);
  const { du, au } = periode(semaine.debut, semaine.fin);
  return {
    classe: courte(classe),
    classes: classes.map(courte),
    du,
    au,
    notions: colonnes,
    freine: frein ? { notion: frein.notion, eleves: frein.eleves.length } : null,
    eleves: eleves.map((e): EleveSuivi => {
      const [mes, minutes] = [parties.filter((p) => p.eleve === e.id), temps.filter((x) => x.eleve === e.id)];
      const jourTemps = minutes.map((x) => x.jour).sort().at(-1);
      const dates = [mes[0]?.le, jourTemps ? new Date(`${jourTemps}T17:00:00Z`) : undefined].filter((d) => d instanceof Date).sort((a, b) => b.getTime() - a.getTime());
      const notes = colonnes.map((n) => progres.find((p) => p.eleve === e.id && p.notion === n.slug)?.percent ?? null);
      return {
        id: e.id,
        nom: e.nom,
        prenom: e.prenom,
        notes,
        semaines: dernier(histoire.filter((h) => h.eleve === e.id), 6).map((h) => h.percent),
        blocage: phrases.find((p) => p.eleve === e.id)?.texte ?? null,
        activite: dates[0] ? { quand: ilYa(dates[0], maintenant), minutes: minutes.filter((x) => x.jour >= semaine.debut && x.jour <= semaine.fin).reduce((n, x) => n + x.minutes, 0) } : null,
        jeux: mes.slice(0, 3).map(({ titre, points, total }) => ({ titre, points, total })),
        aTravailler: plusFaible(colonnes, notes),
        partage: e.partage,
      };
    }),
  };
}

const plusFaible = (n: readonly Notion[], notes: readonly (number | null)[]): Notion | null => {
  const l = n.flatMap((notion, i) => (notes[i] === null || notes[i] === undefined ? [] : [{ notion, note: notes[i] }])).sort((a, b) => a.note - b.note);
  return l[0]?.notion ?? null;
};

/** Le genre affiché vient de la civilité choisie par la personne, sinon le texte reste neutre. */
const genreDe = (affiche: string | null): Fiche["genre"] => (/^(mme|madame)\b/i.test(affiche ?? "") ? "f" : /^(m\.|monsieur)/i.test(affiche ?? "") ? "m" : "x");

export async function fiche(tx: Tx, qui: Qui, eleveId: string, classes: readonly MaClasse[], maintenant: Date): Promise<Fiche | null> {
  const inscrits = await tx.select({ classe: t.enrollments.classId }).from(t.enrollments).where(and(eq(t.enrollments.studentId, eleveId), isNull(t.enrollments.leftAt)));
  const classe = classes.find((c) => inscrits.some((i) => i.classe === c.id));
  const e = classe && (await elevesDe(tx, classe.id)).find((x) => x.id === eleveId);
  if (!classe || !e) return null;
  const s = derniereSemaine(maintenant);
  const [temps] = await tx.select({ n: sql<number>`coalesce(sum(${t.playTime.minutes}), 0)::int` }).from(t.playTime).where(and(eq(t.playTime.studentId, e.id), eq(t.playTime.classId, classe.id), sql`${t.playTime.day} between ${s.debut} and ${s.fin}`));
  const cibles = await tx
    .select({ fini: t.assignmentTargets.completedAt, status: t.assignments.status, opensAt: t.assignments.opensAt, dueAt: t.assignments.dueAt })
    .from(t.assignmentTargets)
    .innerJoin(t.assignments, and(eq(t.assignments.id, t.assignmentTargets.assignmentId), isNull(t.assignments.deletedAt)))
    .where(and(eq(t.assignmentTargets.studentId, e.id), eq(t.assignmentTargets.classId, classe.id)));
  const donnes = cibles.filter((c) => ["ouvert", "termine"].includes(etatReel(c, maintenant)));
  const progres = await tx
    .select({ slug: t.skills.slug, nom: t.skills.name, percent: t.skillProgress.percent, erreur: t.skillProgress.frequentError, exemple: t.skillProgress.errorExample })
    .from(t.skillProgress)
    .innerJoin(t.skills, eq(t.skills.slug, t.skillProgress.skillSlug))
    .where(and(eq(t.skillProgress.studentId, e.id), eq(t.skillProgress.classId, classe.id)))
    .orderBy(asc(t.skills.position));
  const debut = ajouterJours(lundiDe(jourIso(maintenant)), -12 * 7);
  const avant = await tx
    .select({ slug: t.skillHistory.skillSlug, percent: t.skillHistory.percent, semaine: t.skillHistory.weekStart })
    .from(t.skillHistory)
    .where(and(eq(t.skillHistory.studentId, e.id), eq(t.skillHistory.classId, classe.id), isNotNull(t.skillHistory.skillSlug), sql`${t.skillHistory.weekStart} >= ${debut}`))
    .orderBy(asc(t.skillHistory.weekStart));
  const ecarts = progres
    .flatMap((p) => {
      const h = avant.find((x) => x.slug === p.slug);
      return h && h.percent !== p.percent ? [{ notion: { slug: p.slug, nom: p.nom }, ecart: p.percent - h.percent, depuis: moisIso(h.semaine) }] : [];
    })
    .sort((a, b) => Math.abs(b.ecart) - Math.abs(a.ecart));
  const [note] = await tx.select({ texte: t.teacherNotes.body }).from(t.teacherNotes).where(and(eq(t.teacherNotes.studentId, e.id), eq(t.teacherNotes.authorId, qui.userId)));
  const [moi] = await tx.select({ affiche: t.users.displayName }).from(t.users).where(eq(t.users.id, qui.userId));
  const erreur = progres.find((p) => p.erreur);
  const faible = progres.toSorted((a, b) => a.percent - b.percent)[0];
  return {
    id: e.id,
    nom: e.nom,
    classe: courte(classe),
    semaine: jourMoisIso(s.debut),
    minutes: temps?.n ?? 0,
    defis: { faits: donnes.filter((c) => c.fini).length, total: donnes.length, retard: donnes.filter((c) => !c.fini && c.dueAt && c.dueAt <= maintenant).length },
    progres: ecarts[0] ?? null,
    notions: progres.map((p) => ({ notion: { slug: p.slug, nom: p.nom }, score: p.percent })),
    erreur: erreur?.erreur ? { texte: erreur.erreur, exemple: erreur.exemple ?? "" } : null,
    aTravailler: faible ? { slug: faible.slug, nom: faible.nom } : null,
    note: note?.texte ?? "",
    genre: genreDe(moi?.affiche ?? null),
    partage: e.partage,
  };
}

/** Une seule note par auteur et par élève. Vide : elle est effacée. */
export async function noter(tx: Tx, qui: Qui, eleve: string, texte: string): Promise<void> {
  if (!texte) {
    await tx.delete(t.teacherNotes).where(and(eq(t.teacherNotes.studentId, eleve), eq(t.teacherNotes.authorId, qui.userId)));
    return;
  }
  await tx.insert(t.teacherNotes).values({ authorId: qui.userId, studentId: eleve, body: texte }).onConflictDoUpdate({ target: [t.teacherNotes.authorId, t.teacherNotes.studentId], set: { body: texte } });
}
