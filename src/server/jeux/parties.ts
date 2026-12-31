import "server-only";
import { and, asc, desc, eq, gte, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { JEUX_EN_EQUIPE, ouvrable, porteur } from "@/jeux/equipe";
import { avancer, briquesDe, estSuite, rejouer, suspecte, type Regles, type Rejeu, type Retour, type Source, type Souvenir } from "@/jeux/moteur";
import type { DonneesIntro, EtatPartie, GesteRefuse, Lieu, Refus } from "@/jeux/partie";
import { reglesDe } from "@/jeux/regles";
import { t, uuidV7, type Tx } from "@/server/db";
import type { Qui } from "@/server/eleve/commun";
import { anneeDe, jeuxOuverts, monDefi } from "@/server/eleve/lectures";
import { maintenant } from "@/server/horloge";
import { etatReel } from "@/server/prof-a/commun";
import { estArrete } from "@/server/securite/drapeaux";
import { instantLocal, momentLocal, peutJouer, type DroitDeJouer } from "@/server/temps-de-jeu";
import { coequipiers, lireEquipe, mesEquipes, ouvrirPourTous, reprendre } from "./equipes";
import { FINALE_MS, graineFinale, laFinale, lireInscription } from "./tournois";

// Le moteur de parties, côté serveur. Une partie est la suite de ses gestes : elle est rejouée à chaque geste, jamais crue sur parole.
// Rien ici ne connaît un jeu en particulier : les règles viennent de `src/jeux/regles.ts`.
// Toutes ces fonctions s'appellent sous l'identité de l'élève : la base ne lui montre et ne lui laisse écrire que ses parties.

const a = t.attempts;
const PAUSE_MAX = 120;

// ---------------------------------------------------------------- Quel jeu, avec quel droit

interface Cible {
  jeu: string;
  titre: string;
  architect: boolean;
  matiere: string;
  minutes: number | null;
  defi: { id: string; classe: string; max: number | null } | null;
  equipe?: { id: string; classe: string };
  tournoi?: { id: string; classe: string | null; ligue: string; finale: boolean; finalAt: Date | null };
}

/** Le jeu demandé, s'il est permis à cet élève maintenant. Ne dit pas pourquoi un jeu est absent. */
async function trouver(tx: Tx, qui: Qui, lieu: Lieu): Promise<Cible | Refus> {
  if (!reglesDe(lieu.modele)) return { etat: "absent" };
  const g = t.games;
  const colonnes = { jeu: g.id, titre: g.title, proprietaire: g.ownerId, matiere: g.subject, minutes: g.minutes };
  const actif = and(eq(g.templateSlug, lieu.modele), eq(t.gameTemplates.status, "actif"));
  if (lieu.defi) {
    if (!(await monDefi(tx, lieu.defi, qui))) return { etat: "absent" };
    const d = t.assignments;
    const [x] = await tx
      .select({ ...colonnes, classe: d.classId, status: d.status, opensAt: d.opensAt, dueAt: d.dueAt, max: d.maxAttempts })
      .from(d)
      .innerJoin(g, eq(g.id, d.gameId))
      .innerJoin(t.gameTemplates, eq(t.gameTemplates.slug, g.templateSlug))
      .innerJoin(t.enrollments, and(eq(t.enrollments.classId, d.classId), eq(t.enrollments.studentId, qui.eleveId), isNull(t.enrollments.leftAt)))
      .where(and(eq(d.id, lieu.defi), actif, eq(g.status, "pret"), isNull(g.deletedAt)));
    if (!x) return { etat: "absent" };
    if (etatReel(x, maintenant()) !== "ouvert") return { etat: "ferme" };
    return { jeu: x.jeu, titre: x.titre, architect: x.proprietaire === null, matiere: x.matiere, minutes: x.minutes, defi: { id: lieu.defi, classe: x.classe, max: x.max } };
  }
  if (lieu.equipe) {
    const q = await lireEquipe(tx, lieu.equipe, qui);
    const [x] = q?.jeu && q.modele === lieu.modele ? await tx.select(colonnes).from(g).innerJoin(t.gameTemplates, eq(t.gameTemplates.slug, g.templateSlug)).where(and(eq(g.id, q.jeu), actif, eq(g.status, "pret"), isNull(g.deletedAt))) : [];
    return q && x ? { jeu: x.jeu, titre: x.titre, architect: x.proprietaire === null, matiere: x.matiere, minutes: x.minutes, defi: null, equipe: { id: q.id, classe: q.classe } } : { etat: "absent" };
  }
  if (lieu.tournoi) {
    const i = await lireInscription(tx, qui, lieu.tournoi);
    if (!i || (lieu.finale && !i.finaliste)) return { etat: "absent" };
    const ici = maintenant();
    // Dès l'heure de la finale, le tournoi ordinaire s'arrête : une partie de plus se mêlerait à celles des finalistes.
    const ouvert = i.etat === "ouvert" && ici >= i.debut && ici <= i.fin && (lieu.finale ? i.finale !== null && ici >= i.finale : i.finale === null || ici < i.finale);
    if (!ouvert || i.refuse || (await estArrete("tournois"))) return { etat: "ferme" };
    const [x] = await tx.select(colonnes).from(g).innerJoin(t.gameTemplates, eq(t.gameTemplates.slug, g.templateSlug)).where(and(eq(g.id, i.jeu), actif, eq(g.status, "pret"), isNull(g.deletedAt)));
    return x ? { jeu: x.jeu, titre: x.titre, architect: x.proprietaire === null, matiere: x.matiere, minutes: x.minutes, defi: null, tournoi: { id: lieu.tournoi, classe: i.classe, ligue: i.ligue, finale: lieu.finale === true, finalAt: i.finale } } : { etat: "absent" };
  }
  // Sans jeu précis, celui d'Architect pour toutes les années, puis celui de son année.
  const [x] = await tx
    .select(colonnes)
    .from(g)
    .innerJoin(t.gameTemplates, eq(t.gameTemplates.slug, g.templateSlug))
    .where(and(actif, jeuxOuverts(tx, await anneeDe(tx, qui)), lieu.jeu ? eq(g.id, lieu.jeu) : isNull(g.ownerId)))
    .orderBy(sql`${g.grade} asc nulls first`, asc(g.createdAt), asc(g.title))
    .limit(1);
  return x ? { jeu: x.jeu, titre: x.titre, architect: x.proprietaire === null, matiere: x.matiere, minutes: x.minutes, defi: null } : { etat: "absent" };
}

/** Le contenu d'une version, tel qu'il est en base. */
export async function lireSource(tx: Tx, version: string): Promise<Source> {
  const [v] = await tx.select({ contenu: t.gameVersions.content }).from(t.gameVersions).where(eq(t.gameVersions.id, version));
  const i = t.gameItems;
  // `answer` est lu comme du texte par la base : Drizzle ferait un nombre de la réponse « 10 ».
  const lignes = await tx.select({ id: i.id, prompt: i.prompt, answer: sql<string>`${i.answer} #>> '{}'`, choices: i.choices, explanation: i.explanation }).from(i).where(eq(i.gameVersionId, version)).orderBy(asc(i.position));
  return { contenu: v?.contenu, lignes: lignes.map(({ choices, explanation, ...l }) => ({ ...l, ...(choices ? { choices } : {}), ...(explanation ? { explanation } : {}) })) };
}
/** Le contenu d'une version, prêt à jouer. `null` : injouable, et l'équipe peut retrouver lequel. */
export async function lireContenu(tx: Tx, regles: Regles, version: string, graine: string, memoire?: () => Promise<Souvenir[]>): Promise<unknown> {
  const source = await lireSource(tx, version);
  const j = regles.lire({ ...source, ...(regles.memoire && memoire ? { memoire: await memoire() } : {}) } as Source, graine);
  if (!j) console.error("Jeu injouable, version", version);
  return j;
}

/**
 * La dernière réponse de l'élève à chaque ligne de ce jeu, avant cette partie. Bornée au début de la partie : une reprise relit la même chose.
 * `partie` : `null` pour celle qui s'ouvre, dont le début est l'heure de la transaction.
 */
const lireMemoire = async (tx: Tx, eleve: string, jeu: string, partie: string | null): Promise<Souvenir[]> => {
  const debut = partie ? sql`(select started_at from attempts where id = ${partie}::uuid)` : sql`now()`;
  return (
    await tx.execute<{ ligne: string; geste: unknown; jours: number }>(sql`
      select distinct on (e.game_item_id) e.game_item_id as ligne, e.answer as geste, (${debut} at time zone 'America/Toronto')::date - (e.created_at at time zone 'America/Toronto')::date as jours
      from attempt_events e join attempts x on x.id = e.attempt_id
      where x.student_id = ${eleve}::uuid and x.game_id = ${jeu}::uuid and e.kind = 'reponse' and e.game_item_id is not null and e.created_at < ${debut} and x.id is distinct from ${partie}::uuid
      order by e.game_item_id, e.created_at desc`)
  ).rows;
};

/** Les parties de cet endroit, et d'aucun autre : une partie d'équipe ne se reprend pas seul, ni une finale en partie ordinaire. */
const endroit = (c: Cible) =>
  c.defi
    ? eq(a.assignmentId, c.defi.id)
    : c.equipe
      ? eq(a.teamId, c.equipe.id)
      : c.tournoi
        ? and(eq(a.tournamentId, c.tournoi.id), c.tournoi.finalAt ? (c.tournoi.finale ? gte(a.startedAt, c.tournoi.finalAt) : lt(a.startedAt, c.tournoi.finalAt)) : undefined)
        : and(isNull(a.assignmentId), eq(a.context, "maison"));
/** Une partie en cours au même endroit. */
const enCoursIci = async (tx: Tx, qui: Qui, c: Cible) =>
  (
    await tx
      .select()
      .from(a)
      .where(and(eq(a.studentId, qui.eleveId), eq(a.gameId, c.jeu), eq(a.status, "en_cours"), endroit(c)))
      .orderBy(desc(a.startedAt))
      .limit(1)
  )[0] ?? null;
type Partie = NonNullable<Awaited<ReturnType<typeof enCoursIci>>>;

const essaisFaits = async (tx: Tx, qui: Qui, defi: string) => (await tx.select({ n: sql<number>`count(*)::int` }).from(a).where(and(eq(a.assignmentId, defi), eq(a.studentId, qui.eleveId))))[0]?.n ?? 0;
/** Une finale se joue une fois, même abandonnée. */
const finaleJouee = async (tx: Tx, qui: Qui, c: Cible) => c.tournoi?.finale === true && (await tx.select({ id: a.id }).from(a).where(and(eq(a.studentId, qui.eleveId), endroit(c))).limit(1)).length > 0;
const reste = (max: number | null, faits: number) => (max === null ? null : Math.max(0, max - faits));

type Arret = Extract<DroitDeJouer, { peut: false }>;
/** L'accueil du jeu. `arret` : le temps de jeu est fini, sauf pour un devoir. Aucune partie n'est créée. */
export async function lireIntro(tx: Tx, qui: Qui, lieu: Lieu): Promise<{ etat: "pret"; intro: DonneesIntro } | { etat: "pause"; arret: Arret } | Refus> {
  const c = await trouver(tx, qui, lieu);
  if ("etat" in c) return c;
  const droit = await peutJouer(tx, qui.eleveId, { devoir: c.defi !== null });
  if (!droit.peut) return { etat: "pause", arret: droit };
  const encore = c.defi ? reste(c.defi.max, await essaisFaits(tx, qui, c.defi.id)) : null;
  const enCours = (await enCoursIci(tx, qui, c)) !== null;
  if (!enCours && (encore === 0 || (await finaleJouee(tx, qui, c)))) return { etat: "epuise" };
  const seul = !c.defi && !c.equipe && !c.tournoi;
  const equipe = seul && JEUX_EN_EQUIPE.includes(lieu.modele) ? { equipe: (await mesEquipes(tx, qui)).find((q) => q.modele === lieu.modele)?.id ?? null } : {};
  const choisi = c.equipe ? { choisi: "equipe" as const } : c.tournoi ? { choisi: c.tournoi.finale ? ("finale" as const) : ("tournoi" as const) } : {};
  return { etat: "pret", intro: { modele: lieu.modele, titre: c.titre, architect: c.architect, matiere: c.matiere, minutes: c.minutes, enCours, defi: c.defi ? { reste: encore } : null, ...equipe, ...choisi } };
}

// ---------------------------------------------------------------- Ouvrir

/**
 * Ouvre une partie, ou rend celle qui est en cours. `recommencer` : abandonne celle en cours, sauf pour un devoir, où elle compte pour un essai.
 * Deux onglets qui ouvrent en même temps reçoivent la même partie.
 */
export async function ouvrirPartie(tx: Tx, qui: Qui, lieu: Lieu, recommencer = false): Promise<EtatPartie | Refus | { etat: "pause" }> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`partie:${qui.eleveId}`}, 0))`);
  const c = await trouver(tx, qui, lieu);
  if ("etat" in c) return c;
  if (!(await peutJouer(tx, qui.eleveId, { devoir: c.defi !== null })).peut) return { etat: "pause" };
  const regles = reglesDe(lieu.modele)!;

  const p = await enCoursIci(tx, qui, c);
  if (p) {
    const lue = recommencer && !c.defi && !c.tournoi?.finale ? null : await relire(tx, regles, p);
    if (lue && tempsFini(lue)) {
      await terminer(tx, qui, p, lue.partie, regles);
      return montrer(regles, lue.j, { ...p, status: "terminee" }, lue.partie, null);
    }
    if (lue) return avecEquipe(tx, p, { ...montrer(regles, lue.j, p, lue.partie, null), ...fermeDans(lue) });
    // Recommencer, ou contenu devenu illisible : cette partie s'arrête là.
    await arreter(tx, p.id);
  }

  const [v] = await tx.select({ id: t.gameVersions.id }).from(t.gameVersions).where(and(eq(t.gameVersions.gameId, c.jeu), isNotNull(t.gameVersions.validatedAt))).orderBy(desc(t.gameVersions.version)).limit(1);
  const id = uuidV7();
  // Les finalistes ont la même grille : le hasard part de leur ligue, pas de leur partie.
  const j = v ? await lireContenu(tx, regles, v.id, c.tournoi?.finale ? graineFinale(c.tournoi.ligue) : id, c.defi || c.equipe || c.tournoi ? undefined : () => lireMemoire(tx, qui.eleveId, c.jeu, null)) : null;
  if (!v || !j) return { etat: "absent" };
  if (c.defi && reste(c.defi.max, await essaisFaits(tx, qui, c.defi.id)) === 0) return { etat: "epuise" };
  if (await finaleJouee(tx, qui, c)) return { etat: "epuise" };
  try {
    // La base revérifie le défi et le nombre d'essais. Dans un point de reprise : son refus ne perd pas la transaction.
    const [nouvelle] = await tx.transaction((ici) =>
      ici
        .insert(a)
        .values({ id, studentId: qui.eleveId, gameId: c.jeu, gameVersionId: v.id, context: c.tournoi ? "tournoi" : c.defi || c.equipe ? "classe" : "maison", classId: c.defi?.classe ?? c.equipe?.classe ?? c.tournoi?.classe ?? null, tournamentId: c.tournoi?.id ?? null, teamId: c.equipe?.id ?? null, mode: c.equipe ? "equipe" : "seul", assignmentId: c.defi?.id ?? null, maxPoints: regles.max(j), itemCount: regles.questions(j) })
        .returning(),
    );
    if (c.equipe) await reprendre(tx, qui, c.equipe.id);
    return avecEquipe(tx, nouvelle!, { ...montrer(regles, j, nouvelle!, rejouer(regles, j, [])!, null), ...(c.tournoi?.finale ? { ferme: FINALE_MS } : {}) });
  } catch (e) {
    if (refusee(e)) return { etat: "ferme" };
    throw e;
  }
}

/** La base a refusé : défi fermé, retiré, ou plus aucun essai. */
export function refusee(e: unknown): boolean {
  for (let x = e; x && typeof x === "object"; x = "cause" in x ? x.cause : undefined) if ("code" in x && x.code === "23514") return true;
  return false;
}

// ---------------------------------------------------------------- Jouer

export const maPartie = async (tx: Tx, id: string, { eleveId }: Qui): Promise<boolean> => (await tx.select({ id: a.id }).from(a).where(and(eq(a.id, id), eq(a.studentId, eleveId)))).length > 0;

/** `fin` : à faire après l'écriture, quand la partie vient de finir. `minutes` : minutes de jeu à ajouter. */
export interface Suite {
  minutes: { jour: string; classe: string | null; plus: number } | null;
  finie: { classe: string | null; jeu: string } | null;
}

/**
 * Un geste. `seq` est son numéro : renvoyé deux fois, il ne compte qu'une fois. La ligne de la partie sert de verrou.
 * `permettreFin` : la limite de parties finies, demandée seulement quand ce geste finit la partie.
 */
export async function jouerGeste(tx: Tx, qui: Qui, d: { partie: string; seq: number; geste: unknown }, permettreFin: () => Promise<number | null>): Promise<{ reponse: EtatPartie | GesteRefuse | Refus; suite: Suite | null }> {
  const rien = (reponse: EtatPartie | GesteRefuse | Refus) => ({ reponse, suite: null });
  const [p] = await tx.select().from(a).where(and(eq(a.id, d.partie), eq(a.studentId, qui.eleveId))).for("update");
  if (!p) return rien({ etat: "absent" });
  const [g] = await tx.select({ modele: t.games.templateSlug }).from(t.games).where(eq(t.games.id, p.gameId));
  const regles = g ? reglesDe(g.modele) : null;
  const lue = regles && (await relire(tx, regles, p));
  if (!regles || !lue || p.status === "abandonnee") return rien({ etat: "absent" });
  // Déjà finie, ou geste déjà compté : on redit où on en est, sans rien ajouter.
  if (p.status === "terminee" || d.seq !== lue.partie.gestes) return rien(await avecEquipe(tx, p, { ...montrer(regles, lue.j, p, lue.partie, null), ...fermeDans(lue) }));
  // Le temps de la finale est passé : la partie se ferme avec les points déjà gagnés, et ce geste ne compte pas.
  if (tempsFini(lue)) {
    await terminer(tx, qui, p, lue.partie, regles);
    return { reponse: montrer(regles, lue.j, { ...p, status: "terminee" }, lue.partie, null), suite: { minutes: null, finie: { classe: p.classId, jeu: p.gameId } } };
  }

  const suite = avancer(regles, lue.j, lue.partie, d.geste);
  if (!suite) return rien({ etat: "impossible" });
  const { coup, partie } = suite;
  // En équipe, l'indice d'un camarade présent attend que lui l'ouvre.
  const rang = p.teamId && d.geste && typeof d.geste === "object" && "indice" in d.geste && typeof d.geste.indice === "number" ? d.geste.indice : null;
  const membres = p.teamId && rang !== null ? await coequipiers(tx, p.teamId) : [];
  if (rang !== null && !ouvrable(membres, rang)) return rien({ etat: "impossible" });
  // Le premier geste n'attend pas : l'élève a déjà lu la question pendant l'ouverture.
  if (lue.partie.gestes > 0 && lue.depuisMs < regles.delai) return rien({ etat: "trop_vite", attendre: Math.ceil(regles.delai - lue.depuisMs) });
  const finie = regles.finie(lue.j, partie.etat);
  if (finie) {
    const attendre = await permettreFin();
    if (attendre !== null) return rien({ etat: "attends", attendre });
  }

  const e = coup.trace;
  await tx.insert(t.attemptEvents).values(
    [{ ...e, geste: d.geste }, ...(coup.autres ?? []).map((x) => ({ ...x, geste: { suite: x.reponse } }))].map((x, i) => ({ attemptId: p.id, seq: d.seq + i, kind: x.genre, gameItemId: x.ligne, answer: x.geste, correct: x.juste, firstTry: x.premier, points: x.points })),
  );
  if (p.teamId && rang !== null && porteur(membres, rang)?.moi) await ouvrirPourTous(tx, qui, p.teamId, rang);
  const temps = await tempsDe(tx, qui, p, d.seq);
  if (finie) {
    const louche = suspecte(regles, { reponses: temps.reponses, justes: partie.justes, questions: p.itemCount, duree: temps.brut * 1000 });
    await tx
      .update(a)
      .set({ status: "terminee", finishedAt: sql`now()`, durationSeconds: Math.round(temps.duree), points: partie.points, firstTryCorrect: partie.justes, ...(louche ? { checkStatus: "a_verifier" as const, checkReason: "trop_rapide" } : {}) })
      .where(eq(a.id, p.id));
  }
  return {
    reponse: await avecEquipe(tx, p, { ...montrer(regles, lue.j, finie ? { ...p, status: "terminee" } : p, partie, coup.retour), ...(finie ? {} : fermeDans(lue)) }),
    suite: { minutes: temps.plus > 0 ? { jour: temps.jour, classe: p.classId, plus: temps.plus } : null, finie: finie ? { classe: p.classId, jeu: p.gameId } : null },
  };
}

const arreter = (tx: Tx, id: string) => tx.update(a).set({ status: "abandonnee" }).where(and(eq(a.id, id), eq(a.status, "en_cours")));
/** « Recommencer » fermé ou quitté pour de bon. Aucun point, aucune brique. Une partie finie reste finie. */
export const abandonnerPartie = async (tx: Tx, qui: Qui, id: string): Promise<boolean> => ((await tx.update(a).set({ status: "abandonnee" }).where(and(eq(a.id, id), eq(a.studentId, qui.eleveId), eq(a.status, "en_cours")))).rowCount ?? 0) > 0;

// ---------------------------------------------------------------- Relire et montrer

interface Lue {
  j: unknown;
  partie: Rejeu<unknown>;
  depuisMs: number;
  /** Finale : âge de la partie, en millisecondes. */
  finale: number | null;
}
const tempsFini = (l: Lue) => l.finale !== null && l.finale > FINALE_MS;
const fermeDans = (l: Lue) => (l.finale === null ? {} : { ferme: Math.max(0, FINALE_MS - l.finale) });
/** Ferme une partie au bout du temps, avec ses points. */
async function terminer(tx: Tx, qui: Qui, p: Partie, partie: Rejeu<unknown>, regles: Regles): Promise<void> {
  const temps = await tempsDe(tx, qui, p, partie.gestes);
  const louche = suspecte(regles, { reponses: temps.reponses, justes: partie.justes, questions: p.itemCount, duree: temps.brut * 1000 });
  await tx.update(a).set({ status: "terminee", finishedAt: sql`now()`, durationSeconds: FINALE_MS / 1000, points: partie.points, firstTryCorrect: partie.justes, ...(louche ? { checkStatus: "a_verifier" as const, checkReason: "trop_rapide" } : {}) }).where(and(eq(a.id, p.id), eq(a.status, "en_cours")));
}
const avecEquipe = async (tx: Tx, p: Pick<Partie, "teamId">, e: EtatPartie): Promise<EtatPartie> => (p.teamId ? { ...e, equipe: { id: p.teamId, membres: await coequipiers(tx, p.teamId) } } : e);

/** Rejoue la partie depuis ses gestes. `null` : contenu illisible. */
async function relire(tx: Tx, regles: Regles, p: Partie): Promise<Lue | null> {
  const f = p.context === "tournoi" ? await laFinale(tx, p) : null;
  const j = await lireContenu(tx, regles, p.gameVersionId, f ? graineFinale(f.ligue) : p.id, p.context === "maison" ? () => lireMemoire(tx, p.studentId, p.gameId, p.id) : undefined);
  if (!j) return null;
  const e = t.attemptEvents;
  const gestes = await tx.select({ geste: e.answer, depuis: sql<number>`(extract(epoch from now() - ${e.createdAt}) * 1000)::float8` }).from(e).where(eq(e.attemptId, p.id)).orderBy(asc(e.seq));
  const partie = rejouer(regles, j, gestes.map((x) => x.geste).filter((g) => !estSuite(g)));
  return partie && { j, partie, depuisMs: gestes.at(-1)?.depuis ?? Infinity, finale: f?.age ?? null };
}

/** Ce qui part au navigateur. En tournoi, ni explication ni « À retenir » : ils diraient les réponses aux autres. */
function montrer(regles: Regles, j: unknown, p: Pick<Partie, "id" | "status" | "context">, partie: Rejeu<unknown>, retour: Retour | null): EtatPartie {
  const tournoi = p.context === "tournoi";
  const finie = p.status === "terminee";
  return {
    etat: finie ? "finie" : "en_cours",
    partie: p.id,
    modele: regles.modele,
    seq: partie.gestes,
    points: partie.points,
    vue: regles.vue(j, partie.etat),
    retour: retour && tournoi ? { ton: retour.ton, message: retour.message } : retour,
    accueil: regles.accueil?.(j, partie.etat) ?? null,
    fin: finie ? { max: regles.max(j), briques: briquesDe(partie.points), retenir: tournoi ? null : (regles.retenir?.(j, partie.etat) ?? null), ...(tournoi ? {} : { libre: true as const }) } : null,
  };
}

// ---------------------------------------------------------------- Temps

/**
 * Durée de la partie, pauses coupées à deux minutes, et minutes pleines ajoutées à la journée par ce geste.
 * Les parties abandonnées comptent aussi : le temps d'écran est passé. `seq` : première ligne écrite par ce geste.
 */
async function tempsDe(tx: Tx, qui: Qui, p: Partie, seq: number) {
  const { jour } = momentLocal(maintenant());
  const r = await tx.execute<{ duree: number; brut: number; reponses: number; avant: number; apres: number }>(sql`
    with g as (
      select e.attempt_id, e.seq, e.kind, extract(epoch from e.created_at - lag(e.created_at, 1, x.started_at) over (partition by e.attempt_id order by e.seq))::float8 as brut
      from attempt_events e join attempts x on x.id = e.attempt_id
      where x.student_id = ${qui.eleveId}::uuid and (x.id = ${p.id}::uuid or (x.started_at >= ${instantLocal(jour, 0).toISOString()}::timestamptz and x.class_id is not distinct from ${p.classId}::uuid))
    ), s as (select *, least(greatest(brut, 0), ${PAUSE_MAX}) as s from g)
    select coalesce(sum(s) filter (where attempt_id = ${p.id}::uuid), 0) as duree, coalesce(sum(brut) filter (where attempt_id = ${p.id}::uuid), 0) as brut,
      count(*) filter (where attempt_id = ${p.id}::uuid and kind in ('reponse', 'bonus'))::int as reponses,
      coalesce(sum(s) filter (where attempt_id <> ${p.id}::uuid or seq < ${seq}), 0) as avant, coalesce(sum(s), 0) as apres
    from s`);
  const x = r.rows[0]!;
  return { jour, duree: x.duree, brut: x.brut, reponses: x.reponses, plus: Math.floor(x.apres / 60) - Math.floor(x.avant / 60) };
}
