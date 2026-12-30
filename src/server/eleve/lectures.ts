import "server-only";
import { and, asc, between, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { DonneesBienvenue } from "@/ecrans/eleve/ElvBienvenue/ElvBienvenue";
import type { DonneesClasses, Tache } from "@/ecrans/eleve/ElvClasses/ElvClasses";
import type { DonneesDefi } from "@/ecrans/eleve/ElvDefi/ElvDefi";
import type { DonneesLecon } from "@/ecrans/eleve/ElvLecon/ElvLecon";
import type { GenreNouvelle, Nouvelle } from "@/ecrans/eleve/ElvMessages/ElvMessages";
import { BADGES, NOTIONS, type Badge, type DonneesProfil } from "@/ecrans/eleve/ElvProfil/ElvProfil";
import type { Trouvailles } from "@/ecrans/eleve/ElvRecherche/ElvRecherche";
import type { DonneesRendu } from "@/ecrans/eleve/ElvRendu/ElvRendu";
import { lireAvatar } from "@/ecrans/eleve/avatar";
import { cheminJeu } from "@/ecrans/eleve/jeux";
import { proposer } from "@/ecrans/eleve/pseudos";
import { heureCourte, jourProche, joursEntre } from "@/i18n/dates-prof";
import { echeance } from "@/i18n/echeance";
import { initiales } from "@/i18n/initiales";
import { jourPasse, jourPasseTitre } from "@/i18n/jours-passes";
import { route } from "@/routes";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { estActif } from "@/server/modeles";
import { etatReel } from "@/server/prof-a/commun";
import { jeuContient, montrable } from "@/server/prof-b/biblio";
import { contient, decouper, motsCherches } from "@/server/prof-b/mots";
import { lireClasses, lireEleve, mesDefis, texteEleve as texte, type Qui } from "./commun";
import { lireBriques } from "./niveau";

/** « avant vendredi », et le jour même « avant 16 h ». */
export const avant = (d: Date, ici: Date): string => (joursEntre(ici, d) === 0 ? heureCourte(d) : echeance(d, ici));

// ---------------------------------------------------------------- Personnage

export async function lireBienvenue(tx: Tx, { eleveId }: Qui): Promise<DonneesBienvenue> {
  const [e] = await tx.select({ prenom: t.students.firstName, pseudo: t.students.pseudo, avatar: t.students.avatar }).from(t.students).where(eq(t.students.id, eleveId));
  if (!e) throw new Error("Élève introuvable après le contrôle");
  const pseudos = proposer(eleveId, e.pseudo);
  const avatar = lireAvatar(e.avatar);
  return { prenom: e.prenom, deja: avatar !== null, avatar: avatar ?? { style: 1, casque: "blanc" }, pseudos, pseudo: e.pseudo ?? pseudos[0]! };
}

// ---------------------------------------------------------------- Mes classes

/** Un travail reste dans la liste deux semaines après la dernière nouvelle. */
const RECENT = 14;
export async function lireMesClasses(tx: Tx, qui: Qui): Promise<DonneesClasses> {
  const ici = maintenant();
  const [eleve, classes] = [await lireEleve(tx, qui), await lireClasses(tx)];
  const de = new Map(classes.map((c) => [c.id, c.de]));
  const defis = await mesDefis(tx, qui, classes);
  const travaux = await derniersTravaux(tx, qui, classes.map((c) => c.id));
  // Un texte déjà envoyé se suit par son travail, même quand l'enseignant le rouvre.
  const aFaire = defis.filter((d) => !d.fait && etatReel(d, ici) === "ouvert" && !travaux.some((x) => x.defi === d.id));
  const lecons = await leconsALire(tx, qui, classes.map((c) => c.id));
  const equipes = classes.length
    ? await tx.select({ id: t.teams.id, classe: t.teams.classId }).from(t.teams).innerJoin(t.teamMembers, and(eq(t.teamMembers.teamId, t.teams.id), eq(t.teamMembers.studentId, qui.eleveId))).where(sql`${t.teams.status} <> 'terminee'`).orderBy(desc(t.teams.createdAt))
    : [];

  const taches: Tache[] = [
    ...travaux.filter((x) => x.etat === "a_reprendre").map((x) => enTache(x, de.get(x.classe) ?? null, ici)),
    ...aFaire.map((d): Tache => {
      const nom = de.get(d.classe);
      const detail = d.dueAt ? (nom ? texte("ElvClasses.defiDe", { de: nom, quand: avant(d.dueAt, ici) }) : texte("ElvClasses.defi", { quand: avant(d.dueAt, ici) })) : nom ? texte("ElvClasses.defiDeSansDate", { de: nom }) : texte("ElvClasses.defiSansDate");
      return { cle: `defi:${d.id}`, genre: "defi", id: d.id, titre: d.titre, detail };
    }),
    ...lecons.map((l): Tache => ({ cle: `lecon:${l.id}`, genre: "lecon", id: l.id, titre: l.titre, detail: l.minutes ? texte("ElvClasses.leconMinutes", { minutes: l.minutes }) : texte("ElvClasses.lecon") })),
    ...travaux.filter((x) => x.etat !== "a_reprendre" && joursEntre(x.repondu ?? x.rendu, ici) <= RECENT).map((x) => enTache(x, de.get(x.classe) ?? null, ici)),
  ];
  return {
    eleve,
    defis: aFaire.length,
    taches,
    classes: classes.map((c) => ({ id: c.id, nom: c.nom, detail: c.de ? texte("ElvClasses.detail", { de: c.de, nombre: c.eleves }) : texte("ElvClasses.detailSansNom", { nombre: c.eleves }), equipe: equipes.find((e) => e.classe === c.id)?.id })),
  };
}
type Travail = Awaited<ReturnType<typeof derniersTravaux>>[number];
function enTache(x: Travail, de: string | null, ici: Date): Tache {
  const quand = jourPasse(x.rendu, ici);
  const detail =
    x.etat === "a_reprendre"
      ? de
        ? texte("ElvClasses.reprendre", { de })
        : texte("ElvClasses.reprendreSansNom")
      : x.repondu
        ? de
          ? texte("ElvClasses.repondu", { quand, de })
          : texte("ElvClasses.reponduSansNom", { quand })
        : texte("ElvClasses.rendu", { quand });
  return { cle: `travail:${x.id}`, genre: "travail", id: x.id, titre: x.titre, detail, presse: x.etat === "a_reprendre" };
}
/** La dernière version de chaque texte. */
async function derniersTravaux(tx: Tx, { eleveId }: Qui, classes: readonly string[]) {
  if (!classes.length) return [];
  const s = t.submissions;
  const l = await tx
    .selectDistinctOn([s.assignmentId], { id: s.id, defi: s.assignmentId, classe: s.classId, titre: t.assignments.title, etat: s.status, rendu: s.submittedAt, repondu: t.feedback.sentAt })
    .from(s)
    .innerJoin(t.assignments, and(eq(t.assignments.id, s.assignmentId), isNull(t.assignments.deletedAt)))
    .leftJoin(t.feedback, and(eq(t.feedback.submissionId, s.id), isNotNull(t.feedback.sentAt)))
    .where(and(eq(s.studentId, eleveId), inArray(s.classId, [...classes])))
    .orderBy(s.assignmentId, desc(s.version));
  return l.sort((a, b) => b.rendu.getTime() - a.rendu.getTime());
}
async function leconsALire(tx: Tx, { eleveId }: Qui, classes: readonly string[]) {
  if (!classes.length) return [];
  const l = t.lessons;
  return tx
    .select({ id: l.id, titre: l.title, minutes: l.minutes })
    .from(l)
    .leftJoin(t.lessonReads, and(eq(t.lessonReads.lessonId, l.id), eq(t.lessonReads.studentId, eleveId)))
    .where(and(inArray(l.classId, [...classes]), eq(l.status, "visible"), isNull(t.lessonReads.id)))
    .orderBy(desc(sql`coalesce(${l.visibleAt}, ${l.createdAt})`), l.title)
    .limit(5);
}

// ---------------------------------------------------------------- Un défi

export const monDefi = async (tx: Tx, id: string, { eleveId }: Qui): Promise<boolean> =>
  (
    await tx
      .select({ id: t.assignments.id })
      .from(t.assignments)
      .innerJoin(t.assignmentTargets, and(eq(t.assignmentTargets.assignmentId, t.assignments.id), eq(t.assignmentTargets.studentId, eleveId)))
      .where(and(eq(t.assignments.id, id), isNull(t.assignments.deletedAt), inArray(t.assignments.status, ["ouvert", "termine"])))
  ).length > 0;

export async function lireDefi(tx: Tx, qui: Qui, id: string): Promise<DonneesDefi> {
  const ici = maintenant();
  const [a, x] = [t.assignments, t.assignmentTargets];
  const [d] = await tx
    .select({ titre: a.title, genre: a.kind, consigne: a.instructions, classe: a.classId, status: a.status, opensAt: a.opensAt, dueAt: a.dueAt, max: a.maxAttempts, montrer: a.showLessonFirst, points: x.bestPoints, sur: x.maxPoints, modele: t.games.templateSlug, minutes: t.games.minutes, lecon: t.lessons.id, resume: t.lessons.summary })
    .from(a)
    .innerJoin(x, and(eq(x.assignmentId, a.id), eq(x.studentId, qui.eleveId)))
    .leftJoin(t.games, eq(t.games.id, a.gameId))
    .leftJoin(t.lessons, eq(t.lessons.id, a.lessonId))
    .where(eq(a.id, id));
  if (!d) throw new Error("Défi introuvable après le contrôle");
  const classe = (await lireClasses(tx)).find((c) => c.id === d.classe);
  const [faits] = await tx.select({ n: sql<number>`count(*)::int` }).from(t.attempts).where(and(eq(t.attempts.assignmentId, id), eq(t.attempts.studentId, qui.eleveId)));
  const [travail] = await tx.select({ id: t.submissions.id }).from(t.submissions).where(and(eq(t.submissions.assignmentId, id), eq(t.submissions.studentId, qui.eleveId))).orderBy(desc(t.submissions.version)).limit(1);
  const ecrit = d.genre === "texte";
  const enPause = d.modele !== null && !(await estActif(tx, d.modele));
  return {
    eleve: await lireEleve(tx, qui),
    titre: d.titre,
    de: classe?.de ?? null,
    classe: classe?.nom ?? "",
    quand: d.dueAt && { jour: jourProche(d.dueAt, ici), heure: heureCourte(d.dueAt) },
    minutes: d.minutes,
    essais: d.max === null ? null : { reste: Math.max(0, d.max - (faits?.n ?? 0)), total: d.max },
    resume: d.montrer ? d.resume : null,
    consigne: d.consigne,
    resultat: d.points !== null && d.sur ? { points: d.points, sur: d.sur } : null,
    ferme: etatReel(d, ici) !== "ouvert",
    ecrit: ecrit ? { travail: travail?.id ?? null } : null,
    lecon: d.lecon,
    jeu: d.modele && !enPause ? cheminJeu(d.modele, { defi: id }) : null,
    enPause,
  };
}

// ---------------------------------------------------------------- Une leçon

export const maLecon = async (tx: Tx, id: string): Promise<boolean> => (await tx.select({ id: t.lessons.id }).from(t.lessons).where(and(eq(t.lessons.id, id), inArray(t.lessons.status, ["visible", "terminee"])))).length > 0;

export async function lireLecon(tx: Tx, qui: Qui, id: string): Promise<DonneesLecon> {
  const ici = maintenant();
  const [l] = await tx.select({ titre: t.lessons.title, pages: t.lessons.pages }).from(t.lessons).where(eq(t.lessons.id, id));
  if (!l) throw new Error("Leçon introuvable après le contrôle");
  const [lue] = await tx.select({ id: t.lessonReads.id }).from(t.lessonReads).where(and(eq(t.lessonReads.lessonId, id), eq(t.lessonReads.studentId, qui.eleveId)));
  const defi = (await mesDefis(tx, qui, await lireClasses(tx))).find((d) => d.lecon === id && d.genre !== "texte" && etatReel(d, ici) === "ouvert");
  const pages = l.pages.map((p) => p.filter((x) => x.trim()).map((x) => ({ texte: x }))).filter((p) => p.length);
  return { eleve: await lireEleve(tx, qui), id, titre: l.titre, pages: pages.length ? pages : [[]], lue: Boolean(lue), jouer: defi ? route("ElvDefi", { id: defi.id }) : null };
}

// ---------------------------------------------------------------- Un travail corrigé

export const monTravail = async (tx: Tx, id: string, { eleveId }: Qui): Promise<boolean> =>
  (await tx.select({ id: t.submissions.id }).from(t.submissions).innerJoin(t.assignments, and(eq(t.assignments.id, t.submissions.assignmentId), isNull(t.assignments.deletedAt))).where(and(eq(t.submissions.id, id), eq(t.submissions.studentId, eleveId)))).length > 0;

export async function lireRendu(tx: Tx, qui: Qui, id: string): Promise<DonneesRendu> {
  const s = t.submissions;
  const [x] = await tx.select({ defi: s.assignmentId, classe: s.classId, version: s.version, texte: s.body, rendu: s.submittedAt, titre: t.assignments.title }).from(s).innerJoin(t.assignments, eq(t.assignments.id, s.assignmentId)).where(and(eq(s.id, id), eq(s.studentId, qui.eleveId)));
  if (!x) throw new Error("Travail introuvable après le contrôle");
  const f = t.feedback;
  const versions = await tx
    .select({ version: s.version, idees: f.ideas, phrases: f.sentences, message: f.message, repondu: f.sentAt })
    .from(s)
    .leftJoin(f, and(eq(f.submissionId, s.id), isNotNull(f.sentAt)))
    .where(and(eq(s.assignmentId, x.defi), eq(s.studentId, qui.eleveId)))
    .orderBy(desc(s.version));
  const r = versions.find((v) => v.version <= x.version && v.repondu);
  const classe = (await lireClasses(tx)).find((c) => c.id === x.classe);
  return {
    eleve: await lireEleve(tx, qui),
    id,
    titre: x.titre,
    quand: jourPasse(x.rendu, maintenant()),
    texte: x.texte,
    de: classe?.de ?? null,
    reponse: r ? { initiales: initiales(classe?.de ?? ""), message: r.message ?? "", idees: r.idees, phrases: r.phrases, avant: r.version < x.version || undefined } : null,
    ameliorable: Boolean(classe) && versions[0]?.version === x.version && r?.version === x.version && x.version < VERSIONS_MAX,
  };
}
/** Assez pour travailler un texte, pas assez pour remplir la base. */
export const VERSIONS_MAX = 20;

// ---------------------------------------------------------------- Moi

export async function lireProfil(tx: Tx, qui: Qui): Promise<DonneesProfil> {
  const [e] = await tx.select({ pseudo: t.students.pseudo }).from(t.students).where(eq(t.students.id, qui.eleveId));
  const [eleve, briques, classes] = [await lireEleve(tx, qui), await lireBriques(tx, qui.eleveId), await lireClasses(tx)];
  const p = t.skillProgress;
  const notions = await tx
    .select({ slug: p.skillSlug, nom: t.skills.name, taux: sql<number>`round(avg(${p.percent}))::int` })
    .from(p)
    .innerJoin(t.skills, eq(t.skills.slug, p.skillSlug))
    .where(eq(p.studentId, qui.eleveId))
    .groupBy(p.skillSlug, t.skills.name, t.skills.position)
    .orderBy(asc(t.skills.position));
  const gagnes = new Set((await tx.select({ slug: t.studentBadges.badgeSlug }).from(t.studentBadges).where(eq(t.studentBadges.studentId, qui.eleveId))).map((b) => b.slug));
  return {
    eleve,
    pseudo: e?.pseudo ?? null,
    classe: classes[0]?.nom ?? null,
    niveau: { suivant: briques.niveau + 1, avance: briques.avance, encore: briques.encore },
    notions: notions.map(({ nom, taux }) => ({ nom, taux })),
    entrainement: await entrainement(tx, qui, notions),
    badges: Object.fromEntries(BADGES.map((b) => [b, gagnes.has(b)])) as Record<Badge, boolean>,
  };
}
/** Un jeu sur la notion la moins sûre qui en a un. */
async function entrainement(tx: Tx, qui: Qui, notions: readonly { slug: string; taux: number }[]): Promise<DonneesProfil["entrainement"]> {
  const faibles = notions.filter((n) => n.taux < 80).sort((a, b) => a.taux - b.taux);
  if (!faibles.length) return null;
  const jeux = await tx.select({ id: t.games.id, modele: t.games.templateSlug, notion: t.games.skillSlug }).from(t.games).where(and(jeuxOuverts(tx, await anneeDe(tx, qui)), inArray(t.games.skillSlug, faibles.map((n) => n.slug)))).orderBy(asc(t.games.title), asc(t.games.id));
  for (const n of faibles) {
    const j = jeux.find((x) => x.notion === n.slug);
    if (j) return { notion: NOTIONS.find((x) => x === n.slug) ?? null, jeu: cheminJeu(j.modele, { jeu: j.id }) };
  }
  return null;
}
export const anneeDe = async (tx: Tx, { eleveId }: Qui): Promise<number> => (await tx.select({ annee: t.students.grade }).from(t.students).where(eq(t.students.id, eleveId)))[0]?.annee ?? 0;
/** Jeux d'Architect et jeux relus de la bibliothèque, de son année ou de l'année voisine. Un jeu donné par la classe passe par son défi. */
export const jeuxOuverts = (tx: Tx, annee: number) =>
  and(
    eq(t.games.status, "pret"),
    isNull(t.games.deletedAt),
    montrable(tx),
    or(isNull(t.games.grade), between(t.games.grade, annee - 1, annee + 1)),
    or(isNull(t.games.ownerId), inArray(t.games.id, tx.select({ id: t.libraryItems.gameId }).from(t.libraryItems).where(eq(t.libraryItems.status, "publie")))),
  );

// ---------------------------------------------------------------- Chercher

/** Un mot d'enfant, et le mot de l'école. Les autres synonymes trouvent des réponses sans qu'on l'annonce. */
const COMPRIS: Record<string, string> = { moins: "soustraction", enlever: "soustraction", plus: "addition", ajouter: "addition", fois: "multiplication", table: "multiplication", partage: "division", partager: "division", demi: "fraction", quart: "fraction", dictee: "orthographe", bete: "animal", planete: "espace", loto: "bingo", maths: "mathématique", math: "mathématique" };
const RESULTATS = 12;

export async function chercherMot(tx: Tx, qui: Qui, mot: string): Promise<Trouvailles> {
  const demandes = motsCherches(mot);
  if (!demandes.length) return { mot, compris: null, resultats: [] };
  const jeux = await tx
    .select({ id: t.games.id, titre: t.games.title, modele: t.games.templateSlug })
    .from(t.games)
    .where(and(jeuxOuverts(tx, await anneeDe(tx, qui)), jeuContient(demandes)))
    .orderBy(desc(isNull(t.games.ownerId)), asc(t.games.title), asc(t.games.id))
    .limit(RESULTATS);
  const classes = new Map((await lireClasses(tx)).map((c) => [c.id, c.nom]));
  const lecons = (await tx.select({ id: t.lessons.id, titre: t.lessons.title, classe: t.lessons.classId, pages: t.lessons.pages }).from(t.lessons).where(inArray(t.lessons.status, ["visible", "terminee"])).orderBy(asc(t.lessons.title), asc(t.lessons.id)).limit(200)).filter((l) => contient(`${l.titre} ${l.pages.flat().join(" ")}`, demandes));
  const [seul, ...reste] = decouper(mot);
  return {
    mot,
    compris: seul && !reste.length ? (COMPRIS[seul] ?? null) : null,
    resultats: [
      ...jeux.map((j) => ({ genre: "jeu" as const, id: j.id, titre: j.titre, jeu: cheminJeu(j.modele, { jeu: j.id }) })),
      ...lecons.map((l) => ({ genre: "lecon" as const, id: l.id, titre: l.titre, classe: l.classe ? (classes.get(l.classe) ?? null) : null })),
    ].slice(0, RESULTATS),
  };
}

// ---------------------------------------------------------------- Nouvelles

const GENRES: Record<string, GenreNouvelle> = { defi: "defi", badge: "badge", ligue: "ligue", correction: "correction" };
export async function lireNouvelles(tx: Tx, qui: Qui): Promise<Nouvelle[]> {
  const n = t.notifications;
  const ici = maintenant();
  const l = await tx.select().from(n).where(eq(n.studentId, qui.eleveId)).orderBy(desc(n.createdAt), desc(n.id)).limit(30);
  return l.map((x) => ({ id: x.id, genre: GENRES[x.kind] ?? "autre", titre: x.title, quand: jourPasseTitre(x.createdAt, ici), lue: x.readAt !== null }));
}
