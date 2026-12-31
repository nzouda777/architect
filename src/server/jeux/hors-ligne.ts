import "server-only";
import { timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, inArray, isNotNull, isNull, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { avancer, briquesDe, depart, suspecte, type Coup } from "@/jeux/moteur";
import { dureeDe, perime, SANS_BILLET, type GesteDate, type JeuGarde, type Paquet } from "@/jeux/hors/paquet";
import { MODELES_JOUABLES, reglesDe } from "@/jeux/regles";
import { t, uuidV7, type Tx } from "@/server/db";
import { lireEleve, lireReglagesEleve, type Qui } from "@/server/eleve/commun";
import { anneeDe, jeuxOuverts } from "@/server/eleve/lectures";
import { maintenant } from "@/server/horloge";
import { etatReel } from "@/server/prof-a/commun";
import { empreinte } from "@/server/securite/empreintes";
import { lireLimites, minutesJouees, momentLocal } from "@/server/temps-de-jeu";
import { lireContenu, lireSource, refusee, type Suite } from "./parties";

// Jouer sans réseau. Les réponses partent alors dans l'appareil : c'est le prix du hors ligne. Voici ce qui le borne.
//   1. Le serveur signe un billet par jeu, pour cet élève. L'identifiant de la partie vient du billet : un billet, une partie, une seule fois.
//   2. Un jeu ne donne qu'un billet par jour, même si le paquet est redemandé cent fois. Quatre jeux libres et trois devoirs au plus.
//   3. Un billet vit sept jours. Après, la partie n'est plus comptée.
//   4. Rien d'autre que les gestes et leurs moments ne revient. Le serveur rejoue tout, et une partie trop rapide attend une personne.
//   5. Jamais de tournoi ni d'équipe : aucun billet n'en parle, et la base les refuse hors ligne.

const [a, g] = [t.attempts, t.games];
const LIBRES = 4;
const DEVOIRS = 3;

const Billet = z.strictObject({ p: z.uuid(), v: z.uuid(), d: z.uuid().nullable(), e: z.int() });
type Billet = z.infer<typeof Billet>;
const signer = (eleve: string, billet: string) => empreinte("limite", "hors-ligne", eleve, billet);
/** Ce repère reste dans l'appareil. Il ne permet pas de retrouver l'élève. */
export const cleAppareil = (eleve: string) => empreinte("limite", "hors-ligne-appareil", eleve).slice(0, 22);
/** Le même jeu, le même jour, le même élève : toujours la même partie. */
function partieDe(eleve: string, cible: string, jour: string): string {
  const b = Buffer.from(empreinte("limite", "hors-ligne-partie", eleve, cible, jour), "base64url").subarray(0, 16);
  b[6] = (b[6]! & 0x0f) | 0x80;
  b[8] = (b[8]! & 0x3f) | 0x80;
  return b.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
function lireBillet(eleve: string, billet: string, signature: string): Billet | null {
  const [x, y] = [Buffer.from(signer(eleve, billet)), Buffer.from(signature)];
  if (x.length !== y.length || !timingSafeEqual(x, y)) return null;
  return Billet.parse(JSON.parse(Buffer.from(billet, "base64url").toString("utf8")));
}

/** Les devoirs ouverts qu'on peut encore faire, puis quelques jeux d'Architect. Les mêmes toute la journée. */
export async function preparerPaquet(tx: Tx, qui: Qui): Promise<Paquet> {
  const ici = maintenant();
  const m = momentLocal(ici);
  const [d, x] = [t.assignments, t.assignmentTargets];
  const colonnes = { jeu: g.id, modele: g.templateSlug, titre: g.title, proprietaire: g.ownerId, matiere: g.subject, minutes: g.minutes };
  const jouable = and(eq(t.gameTemplates.status, "actif"), eq(g.status, "pret"), isNull(g.deletedAt), inArray(g.templateSlug, [...MODELES_JOUABLES]));
  const faits = sql<number>`(select count(*) from attempts y where y.assignment_id = ${d.id} and y.student_id = ${qui.eleveId}::uuid)::int`;
  const devoirs = await tx
    .select({ ...colonnes, defi: d.id, status: d.status, opensAt: d.opensAt, dueAt: d.dueAt, max: d.maxAttempts, faits })
    .from(x)
    .innerJoin(d, eq(d.id, x.assignmentId))
    .innerJoin(g, eq(g.id, d.gameId))
    .innerJoin(t.gameTemplates, eq(t.gameTemplates.slug, g.templateSlug))
    .innerJoin(t.enrollments, and(eq(t.enrollments.classId, d.classId), eq(t.enrollments.studentId, qui.eleveId), isNull(t.enrollments.leftAt)))
    .where(and(eq(x.studentId, qui.eleveId), isNull(d.deletedAt), isNull(x.completedAt), jouable))
    .orderBy(sql`${d.dueAt} asc nulls last`, asc(d.id));
  const libres = await tx
    .select(colonnes)
    .from(g)
    .innerJoin(t.gameTemplates, eq(t.gameTemplates.slug, g.templateSlug))
    .where(and(jouable, isNull(g.ownerId), jeuxOuverts(tx, await anneeDe(tx, qui)), notInArray(g.templateSlug, [...SANS_BILLET])))
    // Un ordre par jour : le premier est le jeu du jour, et le paquet ne change pas quand on le redemande.
    .orderBy(sql`md5(${m.jour} || ${g.id}::text)`)
    .limit(LIBRES);
  const choix = [...devoirs.filter((y) => etatReel(y, ici) === "ouvert" && (y.max === null || y.faits < y.max)).slice(0, DEVOIRS), ...libres.map((y) => ({ ...y, defi: null }))];

  const jeux: JeuGarde[] = [];
  for (const y of choix) {
    const partie = partieDe(qui.eleveId, y.defi ?? y.jeu, m.jour);
    if ((await tx.select({ id: a.id }).from(a).where(eq(a.id, partie))).length) continue;
    const [v] = await tx.select({ id: t.gameVersions.id }).from(t.gameVersions).where(and(eq(t.gameVersions.gameId, y.jeu), isNotNull(t.gameVersions.validatedAt))).orderBy(desc(t.gameVersions.version)).limit(1);
    if (!v || !(await lireContenu(tx, reglesDe(y.modele)!, v.id, partie))) continue;
    const billet = Buffer.from(JSON.stringify({ p: partie, v: v.id, d: y.defi, e: Date.now() } satisfies Billet)).toString("base64url");
    jeux.push({ partie, modele: y.modele, titre: y.titre, architect: y.proprietaire === null, matiere: y.matiere, minutes: y.minutes, defi: y.defi !== null, source: await lireSource(tx, v.id), billet, signature: signer(qui.eleveId, billet) });
  }
  const limites = await lireLimites(tx, qui.eleveId);
  return {
    cle: cleAppareil(qui.eleveId),
    eleve: await lireEleve(tx, qui),
    reglages: (await lireReglagesEleve(tx, qui)).reglages,
    emis: Date.now(),
    temps: limites && { limites, jouees: await minutesJouees(tx, qui.eleveId, m) },
    jeux,
  };
}

export interface Recue {
  /** `refusee` : billet d'un autre, périmé, ou gestes impossibles. L'appareil l'oublie. */
  etat: "comptee" | "deja" | "refusee";
  briques: number;
}
const rien = (etat: "deja" | "refusee"): { recue: Recue; suite: Suite | null } => ({ recue: { etat, briques: 0 }, suite: null });

/** Une partie jouée sans réseau. Tout est recalculé ici : le navigateur n'envoie ni points, ni réussite, ni durée. */
export async function recevoir(tx: Tx, qui: Qui, d: { billet: string; signature: string; debut: number; gestes: GesteDate[] }): Promise<{ recue: Recue; suite: Suite | null }> {
  const b = lireBillet(qui.eleveId, d.billet, d.signature);
  const ici = Date.now();
  if (!b || perime(b.e, ici)) return rien("refusee");
  // Le même verrou que l'ouverture d'une partie : deux envois en même temps passent l'un après l'autre.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`partie:${qui.eleveId}`}, 0))`);
  if ((await tx.select({ id: a.id }).from(a).where(eq(a.id, b.p))).length) return rien("deja");
  const [v] = await tx.select({ jeu: t.gameVersions.gameId, modele: g.templateSlug }).from(t.gameVersions).innerJoin(g, eq(g.id, t.gameVersions.gameId)).where(eq(t.gameVersions.id, b.v));
  const regles = v ? reglesDe(v.modele) : null;
  const j = regles && (await lireContenu(tx, regles, b.v, b.p));
  if (!v || !regles || !j) return rien("refusee");

  let q = depart(regles, j);
  const coups: { coup: Coup<unknown>; geste: GesteDate; seq: number }[] = [];
  for (const x of d.gestes) {
    const s = avancer(regles, j, q, x.g);
    if (!s) return rien("refusee");
    coups.push({ coup: s.coup, geste: x, seq: q.gestes });
    q = s.partie;
  }
  if (!regles.finie(j, q.etat)) return rien("refusee");

  // L'horloge de l'appareil peut se tromper : la partie se place entre le billet et maintenant. Celle qui n'y tient pas est regardée.
  const brut = d.gestes.at(-1)!.t;
  const tient = b.e + brut <= ici;
  const debut = Math.max(b.e, Math.min(d.debut, ici - brut));
  const moment = (ms: number) => new Date(Math.min(debut + ms, ici));
  const recule = d.gestes.some((x, i) => i > 0 && x.t - d.gestes[i - 1]!.t < regles.delai);
  const reponses = coups.reduce((n, { coup }) => n + [coup.trace, ...(coup.autres ?? [])].filter((x) => x.genre === "reponse" || x.genre === "bonus").length, 0);
  const louche = !tient || recule || suspecte(regles, { reponses, justes: q.justes, questions: regles.questions(j), duree: brut });

  const [defi] = b.d ? await tx.select({ classe: t.assignments.classId, limite: t.assignments.dueAt }).from(t.assignments).where(eq(t.assignments.id, b.d)) : [];
  // Commencé après la date limite, retiré, ou plus aucun essai : la partie compte quand même, à la maison. Le travail d'un enfant ne se jette pas.
  const aTemps = defi && (!defi.limite || debut <= defi.limite.getTime());
  const poser = (devoir: { id: string; classe: string } | null) =>
    tx.transaction((essai) =>
      essai.insert(a).values({ id: b.p, studentId: qui.eleveId, gameId: v.jeu, gameVersionId: b.v, context: devoir ? "classe" : "maison", classId: devoir?.classe ?? null, assignmentId: devoir?.id ?? null, offline: true, startedAt: new Date(debut), maxPoints: regles.max(j), itemCount: regles.questions(j) }),
    );
  let classe: string | null = null;
  try {
    if (!defi || !aTemps) await poser(null);
    else {
      await poser({ id: b.d!, classe: defi.classe });
      classe = defi.classe;
    }
  } catch (e) {
    if (!refusee(e)) throw e;
    await poser(null);
  }
  await tx.insert(t.attemptEvents).values(
    coups.flatMap(({ coup, geste, seq }) =>
      [{ ...coup.trace, geste: geste.g }, ...(coup.autres ?? []).map((x) => ({ ...x, geste: { suite: x.reponse } }))].map((x, i) => ({ id: uuidV7(), attemptId: b.p, seq: seq + i, kind: x.genre, gameItemId: x.ligne, answer: x.geste, correct: x.juste, firstTry: x.premier, points: x.points, createdAt: moment(geste.t) })),
    ),
  );
  const fin = moment(brut);
  const duree = Math.round(dureeDe(d.gestes) / 1000);
  await tx
    .update(a)
    .set({ status: "terminee", finishedAt: fin, durationSeconds: Math.min(86_400, duree), points: q.points, firstTryCorrect: q.justes, ...(louche ? { checkStatus: "a_verifier" as const, checkReason: "trop_rapide" } : {}) })
    .where(eq(a.id, b.p));
  const plus = Math.round(duree / 60);
  return { recue: { etat: "comptee", briques: briquesDe(q.points) }, suite: { minutes: plus ? { jour: momentLocal(fin).jour, classe, plus } : null, finie: { classe, jeu: v.jeu } } };
}
