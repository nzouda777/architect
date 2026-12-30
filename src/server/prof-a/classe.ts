import "server-only";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { ClasseVue, LigneEleve, LigneSequence } from "@/ecrans/prof-a/Classe/Classe";
import { jourProche, ouverture } from "@/i18n/dates-prof";
import { route } from "@/routes";
import { t, type Tx } from "@/server/db";
import { codeActuel } from "./classes";
import { avancements, blocages, elevesDe, etatReel, type MaClasse, type Qui } from "./commun";
import { jeuSur, reussites } from "./defis";

export async function vueClasse(tx: Tx, qui: Qui, c: MaClasse, maintenant: Date): Promise<ClasseVue> {
  const [blocage] = await blocages(tx, [c.id]);
  const defis = await tx
    .select({ id: t.assignments.id, titre: t.assignments.title, genre: t.assignments.kind, sequence: t.assignments.sequenceTitle, status: t.assignments.status, opensAt: t.assignments.opensAt, dueAt: t.assignments.dueAt, minutes: t.games.minutes, questions: sql<number>`(select count(*)::int from ${t.gameItems} i where i.game_version_id = (select v.id from ${t.gameVersions} v where v.game_id = ${t.assignments.gameId} order by v.version desc limit 1))`, creeLe: t.assignments.createdAt })
    .from(t.assignments)
    .leftJoin(t.games, eq(t.games.id, t.assignments.gameId))
    .where(and(eq(t.assignments.classId, c.id), isNull(t.assignments.deletedAt)))
    .orderBy(asc(t.assignments.opensAt), asc(t.assignments.createdAt));
  const lecons = await tx
    .select({ id: t.lessons.id, titre: t.lessons.title, status: t.lessons.status, visibleAt: t.lessons.visibleAt, sequence: t.lessons.sequenceTitle, lues: count(t.lessonReads.id) })
    .from(t.lessons)
    .leftJoin(t.lessonReads, eq(t.lessonReads.lessonId, t.lessons.id))
    .where(eq(t.lessons.classId, c.id))
    .groupBy(t.lessons.id)
    .orderBy(asc(t.lessons.visibleAt), asc(t.lessons.createdAt));
  const faits = await avancements(tx, defis.map((d) => d.id));

  const titres = [...new Set([...lecons, ...defis].flatMap((x) => (x.sequence ? [x.sequence] : [])))];
  // La séquence la plus récente d'abord, comme on ouvre un cahier.
  const recente = (s: string) => Math.max(...[...lecons.filter((l) => l.sequence === s).map((l) => l.visibleAt?.getTime() ?? 0), ...defis.filter((d) => d.sequence === s).map((d) => d.opensAt?.getTime() ?? 0)]);
  const sequences = titres
    .sort((a, b) => recente(b) - recente(a))
    .map((titre) => {
      let numero = 0;
      const lignes = [
        ...lecons
          .filter((l) => l.sequence === titre)
          .map((l) => {
            const venir = l.status === "programmee" && l.visibleAt !== null && l.visibleAt > maintenant;
            const ligne: LigneSequence = { id: l.id, genre: "lecon", numero: ++numero, titre: l.titre, lues: l.lues, visible: venir ? ouverture(l.visibleAt!, maintenant) : null, etat: { cle: l.status === "terminee" ? "terminee" : l.status === "brouillon" ? "brouillon" : venir ? "programmee" : "enCours" } };
            return { ligne, le: l.visibleAt };
          }),
        ...defis
          .filter((d) => d.sequence === titre && !(d.genre === "quiz" && etatReel(d, maintenant) === "termine"))
          .map((d) => {
            const etat = etatReel(d, maintenant);
            const vers = etat === "brouillon" || etat === "programme" ? `${route("PrfDefi")}?defi=${d.id}` : route("PrfResultats", { id: d.id });
            const ligne: LigneSequence =
              etat === "brouillon"
                ? { id: d.id, genre: "evaluation", titre: d.titre, detail: [`${d.questions} questions`, d.minutes ? `${d.minutes} minutes` : ""].filter(Boolean).join(", "), etat: { cle: "brouillon" }, vers }
                : { id: d.id, genre: "defi", titre: d.titre, ...(faits.get(d.id) ?? { faits: 0, total: 0 }), ouvre: etat === "programme" && d.opensAt ? ouverture(d.opensAt, maintenant) : null, etat: etat === "termine" ? { cle: "termine" } : etat === "programme" ? { cle: "programme" } : d.dueAt ? { quand: jourProche(d.dueAt, maintenant) } : { cle: "enCours" }, vers };
            return { ligne, le: d.opensAt };
          }),
      ];
      return { titre, lignes: lignes.sort((a, b) => (a.le?.getTime() ?? Infinity) - (b.le?.getTime() ?? Infinity)).map((l) => l.ligne) };
    });
  return {
    id: c.id,
    nom: c.nom,
    eleves: c.eleves,
    code: await codeActuel(tx, c.id),
    blocage: blocage ? { eleves: blocage.eleves.length, notion: blocage.notion, jeuPret: Boolean(await jeuSur(tx, qui, blocage.notion.slug, c.annee)) } : null,
    sequences,
    tableau: await tableau(tx, c, defis, maintenant),
  };
}

type Defi = { id: string; genre: "defi" | "quiz" | "texte"; status: "brouillon" | "programme" | "ouvert" | "termine"; opensAt: Date | null; dueAt: Date | null; sequence: string | null };
/** Le défi et le quiz les plus récents de la séquence, sinon de la classe ; puis ce qu'il vaut mieux proposer ensuite. */
async function tableau(tx: Tx, c: MaClasse, defis: readonly Defi[], maintenant: Date): Promise<LigneEleve[]> {
  const eleves = await elevesDe(tx, c.id);
  const dernier = (genre: "defi" | "quiz") => {
    const l = defis.filter((d) => d.genre === genre && ["ouvert", "termine"].includes(etatReel(d, maintenant))).sort((a, b) => Number(b.sequence !== null) - Number(a.sequence !== null) || (b.opensAt?.getTime() ?? 0) - (a.opensAt?.getTime() ?? 0));
    return l[0]?.id;
  };
  const [defi, quiz] = [dernier("defi"), dernier("quiz")];
  const ids = [defi, quiz].filter((x) => x !== undefined);
  const cibles = ids.length ? await tx.select({ defi: t.assignmentTargets.assignmentId, eleve: t.assignmentTargets.studentId, fini: t.assignmentTargets.completedAt, points: t.assignmentTargets.bestPoints, total: t.assignmentTargets.maxPoints, rappel: t.assignmentTargets.remindedAt }).from(t.assignmentTargets).where(inArray(t.assignmentTargets.assignmentId, ids)) : [];
  const parties = quiz ? await tx.select({ eleve: t.attempts.studentId, justes: t.attempts.firstTryCorrect, items: t.attempts.itemCount }).from(t.attempts).where(and(eq(t.attempts.assignmentId, quiz), eq(t.attempts.status, "terminee"))).orderBy(desc(t.attempts.firstTryCorrect)) : [];
  const quizs = quiz ? ((await reussites(tx, [quiz])).get(quiz) ?? new Map()) : new Map();
  const faibles = await tx
    .select({ eleve: t.skillProgress.studentId, notion: t.skills.name, percent: t.skillProgress.percent })
    .from(t.skillProgress)
    .innerJoin(t.skills, eq(t.skills.slug, t.skillProgress.skillSlug))
    .where(and(eq(t.skillProgress.classId, c.id), sql`${t.skillProgress.percent} < 50`))
    .orderBy(asc(t.skillProgress.percent));
  // La notion qui revient le plus souvent dans la classe nomme le groupe.
  const frequence = new Map<string, number>();
  for (const f of faibles) frequence.set(f.notion, (frequence.get(f.notion) ?? 0) + 1);
  return eleves.map((e) => {
    const cible = (id: string | undefined) => cibles.find((x) => x.defi === id && x.eleve === e.id);
    const [d, q] = [cible(defi), cible(quiz)];
    const p = parties.find((x) => x.eleve === e.id);
    const taux = quizs.get(e.id)?.reussite as number | undefined;
    const groupe = faibles.filter((f) => f.eleve === e.id).sort((a, b) => (frequence.get(b.notion) ?? 0) - (frequence.get(a.notion) ?? 0))[0];
    const enRetard = d !== undefined && d.fini === null;
    return {
      id: e.id,
      nom: e.nom,
      defi: d === undefined ? undefined : d.fini && d.points !== null && d.total !== null && e.partage ? { points: d.points, total: d.total } : d.fini ? undefined : null,
      quiz: q === undefined ? undefined : p ? { points: p.justes, total: p.items, faible: (taux ?? 100) < 50 } : q.fini ? undefined : null,
      suite: !e.partage ? { cle: "partageRefuse" } : taux !== undefined && taux < 50 ? (groupe ? { groupe: groupe.notion.toLowerCase() } : { cle: "aRevoir" }) : enRetard ? { cle: d.rappel ? "rappelEnvoye" : "continuer" } : taux !== undefined && taux >= 80 ? { cle: "niveauSuivant" } : { cle: "continuer" },
    } satisfies LigneEleve;
  });
}
