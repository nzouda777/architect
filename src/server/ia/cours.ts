import "server-only";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, max, ne, sql } from "drizzle-orm";
import { estType, TITRE_COURS_MAX, TYPES, type CarteCours, type CoursVue, type LigneVue, type NomTrouve, type TypeJeu, type TypeVue } from "@/ecrans/ia/contrats";
import { avecSysteme, consommerQuota, t, uuidV7, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { reponseLue } from "@/server/reponses";
import { aMoi, ecrire, etatIA, offreDe, type Acteur } from "./acteur";
import { batir, controlerLigne, doublon, impossible, type Contexte, type FauteJeu, type LigneIA } from "./controles";
import { lireRegles } from "./budget";
import { chercherNoms, prenomsAutour } from "./noms";
import { consignes, decouper, titreDe } from "./phrases";
import { jeuVersResultat, lireJeu, RESULTAT_ANALYSE, type ResultatAnalyse, type ResultatJeu } from "./resultats";
import { jourMoisIso } from "@/i18n/dates-prof";
import type { OptionsTache } from "./taches";

// Déposer un cours, demander un jeu, relire, valider. Le navigateur n'envoie que des corrections : le contenu vient toujours de la base.

const j = t.aiJobs;
const COURS_LISTE = 60;
const PHRASE_BASE_MAX = 2000;

// ---------------------------------------------------------------- 1. Déposer

export interface CoursVoulu {
  titre: string;
  matiere: (typeof t.courses.$inferInsert)["subject"] | null;
  annee: number | null;
  texte: string;
}
export type Depot = { etat: "noms"; noms: NomTrouve[] } | { etat: "court" } | { etat: "ferme"; raison: "cle" | "arret" | "budget" } | { etat: "depose"; cours: string; tache: string };

const jourTitre = () => new Intl.DateTimeFormat("fr-CA", { day: "numeric", month: "long", timeZone: "America/Toronto" }).format(maintenant());
/** L'ordre compte : les noms d'abord. Un cours refusé n'est écrit nulle part. */
export async function deposer(tx: Tx, a: Acteur, d: CoursVoulu, sansTitre: (jour: string) => string): Promise<Depot> {
  const phrases = decouper(d.texte);
  const titre = (d.titre || titreDe(d.texte) || sansTitre(jourTitre())).slice(0, TITRE_COURS_MAX);
  const prenoms = await avecSysteme("noms d'élèves à bloquer", (s) => prenomsAutour(s, a.userId));
  // Le titre compte comme la phrase 0.
  const noms = [...chercherNoms([titre], { prenoms }).map((n) => ({ ...n, phrase: 0 })), ...chercherNoms(phrases, { prenoms })];
  if (noms.length) return { etat: "noms", noms: noms.slice(0, 20) };
  if (phrases.length < 2 || phrases.join(" ").length < 40) return { etat: "court" };
  const ia = await etatIA();
  if (!ia.ouverte) return { etat: "ferme", raison: ia.raison };
  return ecrire(a, tx, async (x) => {
    const [cours, tache] = [uuidV7(), uuidV7()];
    await x.insert(t.courses).values({ id: cours, ownerId: a.userId, title: titre, subject: d.matiere ?? "francais", grade: d.annee, status: "analyse" });
    await x.insert(t.courseSentences).values(phrases.map((body, i) => ({ courseId: cours, position: i + 1, body: body.slice(0, PHRASE_BASE_MAX) })));
    await x.insert(j).values({ id: tache, userId: a.userId, kind: "analyse", courseId: cours, options: { matiere: d.matiere === null } });
    return { etat: "depose", cours, tache };
  });
}
/** L'analyse a échoué ou manque : on la refait, sans redéposer le cours. */
export async function reanalyser(tx: Tx, a: Acteur, cours: string): Promise<{ etat: "deja" } | { etat: "ferme"; raison: "cle" | "arret" | "budget" } | { etat: "lance"; tache: string }> {
  const ia = await etatIA();
  if (!ia.ouverte) return { etat: "ferme", raison: ia.raison };
  return ecrire(a, tx, async (x) => {
    // Le verrou sur le cours : deux clics ne lancent qu'une analyse.
    const [c] = await x.select({ id: t.courses.id }).from(t.courses).where(aMoi(a, cours)).for("update");
    const [vive] = await x.select({ id: j.id }).from(j).where(and(eq(j.courseId, cours), eq(j.kind, "analyse"), ne(j.status, "echec"))).limit(1);
    if (!c || vive) return { etat: "deja" };
    const tache = uuidV7();
    await x.insert(j).values({ id: tache, userId: a.userId, kind: "analyse", courseId: cours });
    await x.update(t.courses).set({ status: "analyse", updatedAt: new Date() }).where(aMoi(a, cours));
    return { etat: "lance", tache };
  });
}
export const effacerCours = (tx: Tx, a: Acteur, cours: string) =>
  ecrire(a, tx, async (x) => {
    await x.update(t.courses).set({ deletedAt: new Date() }).where(aMoi(a, cours));
    return { etat: "efface" as const };
  });

// ---------------------------------------------------------------- 2. Notions et demande d'un jeu

export async function garderNotions(tx: Tx, a: Acteur, cours: string, gardees: readonly string[]): Promise<{ etat: "garde" } | { etat: "vide" }> {
  return ecrire(a, tx, async (x) => {
    const [n] = await x.select({ id: j.id, result: j.result }).from(j).where(and(eq(j.courseId, cours), eq(j.userId, a.userId), eq(j.kind, "analyse"), eq(j.status, "pret"))).orderBy(desc(j.createdAt)).limit(1).for("update");
    const lu = RESULTAT_ANALYSE.safeParse(n?.result);
    if (!n || !lu.success) return { etat: "garde" };
    const notions = lu.data.notions.map((y) => ({ ...y, garde: gardees.includes(y.id) }));
    if (notions.length && !notions.some((y) => y.garde)) return { etat: "vide" };
    await x.update(j).set({ result: { ...lu.data, notions } }).where(eq(j.id, n.id));
    return { etat: "garde" };
  });
}

export type Demande = { etat: "limite"; repart: string } | { etat: "manque" } | { etat: "retire" } | { etat: "deja" } | { etat: "ferme"; raison: "cle" | "arret" | "budget" } | { etat: "lance"; tache: string };
class Annule extends Error {}
/**
 * Demande un jeu. Le quota se prend ici, d'un seul geste de la base ; il revient si la tâche échoue.
 * Deux demandes pour le même jeu : l'index unique n'en garde qu'une, et une seule paie.
 */
export async function preparer(tx: Tx, a: Acteur, d: { cours: string; type: TypeJeu; minutes: 10 | 20 }): Promise<Demande> {
  const ia = await etatIA();
  if (!ia.ouverte) return { etat: "ferme", raison: ia.raison };
  const [m] = await tx.select({ etat: t.gameTemplates.status, offert: t.gameTemplates.offeredToTeachers }).from(t.gameTemplates).where(eq(t.gameTemplates.slug, d.type));
  if (m?.etat !== "actif" || !m.offert) return { etat: "retire" };
  const offre = a.equipe ? null : await offreDe(tx, a);
  const repart = offre ? jourMoisIso(offre.repart) : "";
  return ecrire(a, tx, async (x) => {
    const [c] = await x.select({ etat: t.courses.status, annee: t.courses.grade }).from(t.courses).where(aMoi(a, d.cours)).for("update");
    if (!c || c.etat === "analyse") return { etat: "deja" };
    const [ana] = await x.select({ result: j.result }).from(j).where(and(eq(j.courseId, d.cours), eq(j.kind, "analyse"), eq(j.status, "pret"))).orderBy(desc(j.createdAt)).limit(1);
    const analyse = RESULTAT_ANALYSE.safeParse(ana?.result).data;
    const [vive] = await x.select().from(j).where(and(eq(j.courseId, d.cours), eq(j.kind, "proposition"), eq(j.templateSlug, d.type), inArray(j.status, ["attente", "en_cours", "pret", "valide"])));
    // Une ligne sans contenu (cours de démonstration) est une place libre, pas une proposition.
    if (vive && (vive.status === "attente" || vive.status === "en_cours" || vive.result !== null || vive.gameId !== null)) return { etat: "deja" };
    if ((analyse ? (analyse.types[d.type]?.fit ?? 0) === 0 : vive?.fit === "informations_manquantes") || impossible(d.type, await contexte(x, a, d.cours, c.annee))) return { etat: "manque" };
    const options: OptionsTache = { minutes: d.minutes, notions: analyse?.notions.filter((n) => n.garde).map((n) => n.titre) ?? [], ...(offre ? { quota: offre.periode } : {}) };
    try {
      // Un point de retour : si le quota est plein, la ligne disparaît avec lui.
      return await x.transaction(async (y): Promise<Demande> => {
        const neuve = uuidV7();
        const [l] = vive
          ? await y.update(j).set({ status: "attente", tries: 0, options: { ...options }, errorCode: null, startedAt: null, finishedAt: null }).where(and(eq(j.id, vive.id), inArray(j.status, ["pret", "valide"]), isNull(j.result), isNull(j.gameId))).returning({ id: j.id })
          : await y.insert(j).values({ id: neuve, userId: a.userId, kind: "proposition", courseId: d.cours, templateSlug: d.type, options: { ...options } }).onConflictDoNothing().returning({ id: j.id });
        if (!l) return { etat: "deja" };
        if (offre && (await consommerQuota(y, { compteur: "jeu_ia", periode: offre.periode, limite: offre.jeux.max })) === null) throw new Annule();
        return { etat: "lance", tache: l.id };
      });
    } catch (e) {
      if (e instanceof Annule) return { etat: "limite", repart };
      throw e;
    }
  });
}

// ---------------------------------------------------------------- 3. Relire

async function phrasesDe(tx: Tx, cours: string): Promise<{ id: string; p: string }[]> {
  return tx.select({ id: t.courseSentences.id, p: t.courseSentences.body }).from(t.courseSentences).where(eq(t.courseSentences.courseId, cours)).orderBy(asc(t.courseSentences.position));
}
async function contexte(tx: Tx, a: Pick<Acteur, "userId">, cours: string, annee: number | null): Promise<Contexte> {
  const phrases = (await phrasesDe(tx, cours)).map((x) => x.p);
  const [prenoms, regles] = await avecSysteme("contrôles d'un jeu de l'IA", async (s) => [await prenomsAutour(s, a.userId), await lireRegles(s)] as const);
  return { phrases, ecartees: consignes(phrases), annee, prenoms, liberte: regles.liberte };
}

interface Ouverte {
  tache: typeof j.$inferSelect;
  type: TypeJeu;
  cours: typeof t.courses.$inferSelect;
  ctx: Contexte;
  r: ResultatJeu;
}
/** Verrouille la proposition le temps de l'écrire : deux onglets ne se marchent pas dessus. */
async function ouvrir(x: Tx, a: Acteur, tache: string): Promise<Ouverte | null> {
  const [l] = await x.select().from(j).where(and(eq(j.id, tache), eq(j.userId, a.userId), eq(j.kind, "proposition"), inArray(j.status, ["pret", "valide"]))).for("update");
  if (!l?.courseId || !estType(l.templateSlug)) return null;
  const [cours] = await x.select().from(t.courses).where(aMoi(a, l.courseId));
  if (!cours) return null;
  const ctx = await contexte(x, a, cours.id, cours.grade);
  const r = lireJeu(l.templateSlug, l.result, ctx.phrases) ?? (await relireJeu(x, l.gameId, l.templateSlug, ctx.phrases));
  return r ? { tache: l, type: l.templateSlug, cours, ctx, r } : null;
}
async function relireJeu(x: Tx, jeu: string | null, type: TypeJeu, phrases: readonly string[]): Promise<ResultatJeu | null> {
  if (!jeu) return null;
  const v = t.gameVersions;
  const [version] = await x.select({ id: v.id, contenu: v.content }).from(v).where(eq(v.gameId, jeu)).orderBy(desc(v.version)).limit(1);
  if (!version) return null;
  const i = t.gameItems;
  const items = await x.select({ prompt: i.prompt, answer: reponseLue, choices: i.choices, explanation: i.explanation, source: i.sourceText }).from(i).where(eq(i.gameVersionId, version.id)).orderBy(asc(i.position));
  return items.length ? jeuVersResultat(type, items, version.contenu, phrases) : null;
}

export interface Correction {
  id: string;
  a: string;
  b: string;
  choix?: string[];
  explication?: string;
  garde: boolean;
  validee: boolean;
}
export type Correctif = { etat: "garde"; fautes: FauteJeu[] } | { etat: "change" };
/** Enregistre ce que la personne a corrigé. Une ligne fautive est gardée telle quelle et signalée : son travail ne se perd pas. Corriger un jeu validé le remet à relire. */
export async function corriger(tx: Tx, a: Acteur, tache: string, corrections: readonly Correction[]): Promise<Correctif> {
  return ecrire(a, tx, async (x) => {
    const o = await ouvrir(x, a, tache);
    if (!o) return { etat: "change" };
    const fautes: FauteJeu[] = [];
    let change = false;
    const lignes = o.r.lignes.map((l): LigneIA => {
      const c = corrections.find((y) => y.id === l.id);
      if (!c || l.reserve) return l;
      const texte = c.a !== l.a || c.b !== l.b || (c.choix && c.choix.join("|") !== l.choix?.join("|")) || (c.explication !== undefined && c.explication !== (l.explication ?? ""));
      if (texte || c.garde !== l.garde) change = true;
      const n: LigneIA = { ...l, garde: c.garde, validee: c.validee, ...(texte ? { a: c.a, b: c.b, choix: c.choix ?? l.choix, explication: c.explication || undefined, doute: "corrigee" as const } : {}) };
      if (n.garde) {
        const v = controlerLigne(o.type, n, o.r, o.ctx, n.doute === "corrigee");
        if ("refus" in v) {
          fautes.push({ code: v.refus, ligne: n.id });
          n.validee = false;
        }
      } else n.validee = false;
      return n;
    });
    const vues: LigneIA[] = [];
    for (const l of lignes.filter((y) => y.garde && !y.reserve)) {
      const d = fautes.some((f) => f.ligne === l.id) ? null : doublon(o.type, l, vues);
      if (d) {
        fautes.push({ code: d, ligne: l.id });
        l.validee = false;
      } else vues.push(l);
    }
    await x.update(j).set({ result: { ...o.r, lignes }, ...(change ? { status: "pret" as const } : {}) }).where(eq(j.id, tache));
    if (change && o.tache.status === "valide") await retirerJeu(x, o.tache.gameId);
    return { etat: "garde", fautes };
  });
}
/** Montre la prochaine ligne de la réserve. Elle a déjà passé les contrôles ; elle ne coûte rien. */
export const autreLigne = (tx: Tx, a: Acteur, tache: string) =>
  ecrire(a, tx, async (x) => {
    const o = await ouvrir(x, a, tache);
    const i = o?.r.lignes.findIndex((l) => l.reserve) ?? -1;
    if (!o || i < 0) return { etat: "fini" as const };
    const lignes = o.r.lignes.map((l, k) => (k === i ? { ...l, reserve: false } : l));
    await x.update(j).set({ result: { ...o.r, lignes }, status: "pret" }).where(eq(j.id, tache));
    if (o.tache.status === "valide") await retirerJeu(x, o.tache.gameId);
    return { etat: "ajoutee" as const };
  });

// ---------------------------------------------------------------- 4. Valider

const donneAUneClasse = async (x: Tx, jeu: string): Promise<boolean> => (await x.select({ id: t.assignments.id }).from(t.assignments).where(and(eq(t.assignments.gameId, jeu), isNull(t.assignments.deletedAt))).limit(1)).length > 0;
const partage = async (x: Tx, jeu: string): Promise<boolean> => (await x.select({ id: t.libraryItems.id }).from(t.libraryItems).where(and(eq(t.libraryItems.gameId, jeu), inArray(t.libraryItems.status, ["en_attente", "publie"]))).limit(1)).length > 0;
/** Un jeu à relire de nouveau ne se donne plus. S'il est déjà entre des mains, sa version validée reste en place : la suivante sera une copie. */
async function retirerJeu(x: Tx, jeu: string | null) {
  if (!jeu || (await donneAUneClasse(x, jeu)) || (await partage(x, jeu))) return;
  await x.update(t.games).set({ status: "a_relire", updatedAt: new Date() }).where(eq(t.games.id, jeu));
}
const minutesDe = (lignes: number) => Math.max(2, Math.round((lignes * 40) / 60));

export type Validation = { etat: "valide"; jeu: string } | { etat: "fautes"; fautes: FauteJeu[] } | { etat: "retire" } | { etat: "change" };
/** La personne a relu : le jeu existe à partir d'ici, signé par elle. Tous les contrôles sont refaits juste avant la base. */
export async function valider(tx: Tx, a: Acteur, tache: string, titreDuJeu: (type: TypeJeu, cours: string) => string): Promise<Validation> {
  return ecrire(a, tx, async (x) => {
    const o = await ouvrir(x, a, tache);
    if (!o) return { etat: "change" };
    if (o.tache.status === "valide" && o.tache.gameId) return { etat: "valide", jeu: o.tache.gameId };
    const [m] = await x.select({ etat: t.gameTemplates.status }).from(t.gameTemplates).where(eq(t.gameTemplates.slug, o.type));
    if (m?.etat !== "actif") return { etat: "retire" };
    const [ancien] = o.tache.gameId ? await x.select({ id: t.games.id }).from(t.games).where(and(eq(t.games.id, o.tache.gameId), eq(t.games.ownerId, a.userId), isNull(t.games.deletedAt))).for("update") : [];
    const garde = ancien && !(await partage(x, ancien.id)) ? ancien.id : null;
    const id = garde ?? uuidV7();
    const b = batir(o.type, o.r.lignes, o.r, o.ctx, id);
    if (!b.ok) return { etat: "fautes", fautes: b.fautes };
    const g = { title: titreDuJeu(o.type, o.cours.title).slice(0, 160), subject: o.cours.subject, grade: o.cours.grade, minutes: minutesDe(b.lignes.length), status: "pret" as const, updatedAt: new Date() };
    if (garde) await x.update(t.games).set(g).where(eq(t.games.id, garde));
    else await x.insert(t.games).values({ id, ownerId: a.userId, templateSlug: o.type, origin: "ia", courseId: o.cours.id, ...g });
    const v = t.gameVersions;
    const [n] = await x.select({ n: max(v.version) }).from(v).where(eq(v.gameId, id));
    const [modele] = await x.select({ id: t.gameTemplateVersions.id }).from(t.gameTemplateVersions).where(and(eq(t.gameTemplateVersions.templateSlug, o.type), eq(t.gameTemplateVersions.status, "en_service")));
    const version = uuidV7();
    const maintenantVrai = new Date();
    await x.insert(v).values({ id: version, gameId: id, version: (n?.n ?? 0) + 1, templateVersionId: modele?.id ?? null, content: b.jeu.contenu, validatedBy: a.userId, validatedAt: maintenantVrai });
    const phrases = await phrasesDe(x, o.cours.id);
    // La frise est remise en ordre par `batir` : chaque ligne retrouve sa source par son contenu, pas par son rang.
    const sources = o.type === "frise" ? [...b.lignes].sort((p, q) => Number(p.b) - Number(q.b)) : b.lignes;
    await x.insert(t.gameItems).values(
      b.jeu.lignes.map((l, i) => {
        const s = sources[i]!;
        return { gameVersionId: version, position: i + 1, prompt: l.prompt, answer: l.answer, choices: l.choices ?? null, explanation: l.explanation ?? null, sentenceId: phrases[s.phrase - 1]?.id ?? null, sourceText: s.source, byAi: s.doute !== "corrigee", validatedAt: maintenantVrai };
      }),
    );
    const lignes = o.r.lignes.map((l) => ({ ...l, validee: l.garde && !l.reserve }));
    await x.update(j).set({ status: "valide", gameId: id, result: { ...o.r, lignes } }).where(eq(j.id, tache));
    return { etat: "valide", jeu: id };
  });
}
/** Revenir sur sa validation. */
export const devalider = (tx: Tx, a: Acteur, tache: string) =>
  ecrire(a, tx, async (x) => {
    const [l] = await x.update(j).set({ status: "pret" }).where(and(eq(j.id, tache), eq(j.userId, a.userId), eq(j.status, "valide"))).returning({ jeu: j.gameId });
    if (l) await retirerJeu(x, l.jeu);
    return { etat: "fait" as const };
  });

/** L'équipe envoie les jeux validés d'un cours à la relecture d'une autre personne. Rien n'est publié ici. */
export const envoyerEnRelecture = (tx: Tx, a: Acteur, cours: string, textes: { auteur: string; sujet: (matiere: string, annee: number | null) => string }) =>
  ecrire(a, tx, async (x) => {
    const jeux = await x
      .select({ id: t.games.id, matiere: t.games.subject, annee: t.games.grade })
      .from(j)
      .innerJoin(t.games, eq(t.games.id, j.gameId))
      .innerJoin(t.courses, eq(t.courses.id, j.courseId))
      .where(and(aMoi(a, cours), eq(j.kind, "proposition"), eq(j.status, "valide"), isNull(t.games.deletedAt)));
    if (!jeux.length) return { etat: "vide" as const };
    const l = await x
      .insert(t.libraryItems)
      .values(jeux.map((g) => ({ gameId: g.id, sharedBy: a.userId, authorLabel: textes.auteur, subjectLabel: textes.sujet(g.matiere, g.annee), toCheck: "exactitude" as const })))
      .onConflictDoUpdate({ target: t.libraryItems.gameId, set: { status: "en_attente", submittedAt: new Date() }, setWhere: inArray(t.libraryItems.status, ["correction", "refuse", "retire"]) })
      .returning({ id: t.libraryItems.id });
    return { etat: "envoye" as const, nombre: l.length };
  });

// ---------------------------------------------------------------- Lire

const FITS = { tres_adapte: 2, adapte: 1, informations_manquantes: 0 } as const;
const enVue = (l: LigneIA): LigneVue => ({ id: l.id, a: l.a, b: l.b, choix: l.choix, explication: l.explication, phrase: l.phrase, source: l.source, garde: l.garde, validee: l.validee, doute: l.doute });

export async function listeCours(tx: Tx, qui: { userId: string } | null): Promise<CarteCours[]> {
  const c = t.courses;
  const l = await tx
    .select({ id: c.id, titre: c.title, matiere: c.subject, annee: c.grade, par: t.users.name })
    .from(c)
    .leftJoin(t.users, eq(t.users.id, c.ownerId))
    .where(and(isNull(c.deletedAt), qui ? eq(c.ownerId, qui.userId) : undefined))
    .orderBy(desc(c.createdAt), asc(c.title))
    .limit(COURS_LISTE);
  if (!l.length) return [];
  const ids = l.map((x) => x.id);
  const valides = new Map((await tx.select({ cours: j.courseId, n: count() }).from(j).where(and(inArray(j.courseId, ids), eq(j.kind, "proposition"), eq(j.status, "valide"), isNotNull(j.gameId))).groupBy(j.courseId)).map((x) => [x.cours, x.n]));
  const donnes = await classesServies(tx, ids);
  const envoyes = await enRelecture(tx, ids);
  return l.map((x) => ({ ...x, par: qui ? null : x.par, valides: valides.get(x.id) ?? 0, donne: donnes.get(x.id) ?? null, envoye: envoyes.has(x.id) }));
}
/** La classe qui a reçu un jeu tiré de chaque cours. */
async function classesServies(tx: Tx, cours: readonly string[]): Promise<Map<string | null, string>> {
  const l = await tx
    .selectDistinct({ cours: t.games.courseId, classe: t.classes.name })
    .from(t.assignments)
    .innerJoin(t.games, eq(t.games.id, t.assignments.gameId))
    .innerJoin(t.classes, eq(t.classes.id, t.assignments.classId))
    .where(and(inArray(t.games.courseId, [...cours]), eq(t.games.origin, "ia"), isNull(t.assignments.deletedAt), ne(t.assignments.status, "brouillon")));
  return new Map(l.map((x) => [x.cours, x.classe]));
}
const enRelecture = async (tx: Tx, cours: readonly string[]): Promise<Set<string | null>> =>
  new Set((await tx.select({ cours: t.games.courseId }).from(t.libraryItems).innerJoin(t.games, eq(t.games.id, t.libraryItems.gameId)).where(and(inArray(t.games.courseId, [...cours]), eq(t.games.origin, "ia"), inArray(t.libraryItems.status, ["en_attente", "publie"])))).map((x) => x.cours));

/** Un cours et ses douze types. La base décide de ce que la personne peut lire ; `modifiable` dit si elle peut y toucher. */
export async function lireCoursVue(tx: Tx, qui: Acteur, id: string): Promise<CoursVue | null> {
  const [c] = await tx.select({ c: t.courses, par: t.users.name }).from(t.courses).leftJoin(t.users, eq(t.users.id, t.courses.ownerId)).where(and(eq(t.courses.id, id), isNull(t.courses.deletedAt), qui.equipe ? undefined : eq(t.courses.ownerId, qui.userId)));
  if (!c) return null;
  const phrases = (await phrasesDe(tx, id)).map((x) => x.p);
  const taches = await tx.select().from(j).where(and(eq(j.courseId, id), inArray(j.kind, ["analyse", "proposition"]))).orderBy(desc(j.createdAt), desc(j.id));
  const ana = taches.find((x) => x.kind === "analyse");
  const analyse: ResultatAnalyse | null = RESULTAT_ANALYSE.safeParse(taches.find((x) => x.kind === "analyse" && x.status === "pret")?.result).data ?? null;
  const offerts = new Set((await tx.select({ slug: t.gameTemplates.slug }).from(t.gameTemplates).where(and(eq(t.gameTemplates.status, "actif"), eq(t.gameTemplates.offeredToTeachers, true)))).map((x) => x.slug));
  const ctx = { phrases, ecartees: consignes(phrases), annee: c.c.grade, prenoms: [], liberte: "fidele" } as const;
  const types: TypeVue[] = [];
  for (const type of TYPES) {
    const miennes = taches.filter((x) => x.kind === "proposition" && x.templateSlug === type);
    const x = miennes.find((y) => y.status !== "echec" && y.status !== "abandonne") ?? miennes[0];
    // Un type mis en pause disparaît, sauf si un jeu a déjà été préparé avec lui.
    if (!offerts.has(type) && !(x && (x.status === "valide" || x.result))) continue;
    const r = x && (x.status === "pret" || x.status === "valide") ? (lireJeu(type, x.result, phrases) ?? (await relireJeu(tx, x.gameId, type, phrases))) : null;
    const note = analyse?.types[type];
    const fit = note ? note.fit : x?.fit ? FITS[x.fit] : impossible(type, ctx) ? 0 : 1;
    const etat = !x || x.status === "abandonne" ? "a_preparer" : x.status === "attente" || x.status === "en_cours" ? "en_cours" : x.status === "echec" ? "echec" : r ? (x.status === "valide" ? "valide" : "pret") : "a_preparer";
    types.push({
      type,
      fit: x?.errorCode === "manque" ? 0 : r && fit === 0 ? 1 : fit,
      raison: note?.raison || x?.fitReason || "",
      etat,
      tache: x?.id ?? null,
      jeu: x?.status === "valide" ? x.gameId : null,
      lignes: r?.lignes.filter((l) => !l.reserve).map(enVue) ?? [],
      reserve: r?.lignes.filter((l) => l.reserve).length ?? 0,
      refusees: r?.refus.length ?? 0,
      etals: r?.etals ?? [],
      erreur: etat === "echec" ? (x?.errorCode ?? "service") : null,
    });
  }
  return {
    id,
    titre: c.c.title,
    matiere: c.c.subject,
    annee: c.c.grade,
    par: qui.equipe ? c.par : null,
    modifiable: c.c.ownerId === qui.userId,
    phrases,
    ecartees: consignes(phrases),
    horsSujet: analyse?.horsSujet ?? false,
    etat: ana && (ana.status === "attente" || ana.status === "en_cours") ? "analyse" : ana?.status === "echec" ? "echec" : "pret",
    erreur: ana?.status === "echec" ? ana.errorCode : null,
    notions: analyse?.notions.map(({ id: n, titre, source, garde }) => ({ id: n, titre, source, garde })) ?? [],
    types,
    donne: (await classesServies(tx, [id])).get(id) ?? null,
    envoye: (await enRelecture(tx, [id])).has(id),
  };
}
/** Tâches en attente depuis dix secondes : la suite de la première demande n'a pas eu lieu, l'écran qui attend la relance. */
export const enAttente = async (tx: Tx, a: Acteur, cours: string): Promise<string[]> =>
  (await tx.select({ id: j.id }).from(j).where(and(eq(j.courseId, cours), eq(j.userId, a.userId), eq(j.status, "attente"), sql`${j.createdAt} < now() - interval '10 seconds'`))).map((x) => x.id);
