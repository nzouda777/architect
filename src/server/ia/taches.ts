import "server-only";
import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { BORNES_IA, estType, TYPES, type TypeJeu } from "@/ecrans/ia/contrats";
import { avecSysteme, rendreQuota, t, uuidV7, type Tx } from "@/server/db";
import { alerter } from "@/server/securite/alertes";
import { estArrete } from "@/server/securite/drapeaux";
import { lireRegles, reserver } from "./budget";
import { demandeAnalyse, demandeJeu, reglesDe, type DemandeJeu } from "./consignes";
import { controler, estSource, impossible, type Contexte } from "./controles";
import { ErreurIA, jetonsEstimes, modeleCourant, SORTIE_MAX, type CodeIA, type Demande, type Jetons, type Modele } from "./modele";
import { motInterdit } from "./mots";
import { contientNom, prenomsAutour } from "./noms";
import { consignes } from "./phrases";
import { coutDe } from "./reglages";
import type { ResultatAnalyse, ResultatJeu } from "./resultats";
import type { SortieAnalyse } from "./schemas";

// Une demande à l'IA est une ligne de `ai_jobs`. Elle survit à une coupure : la tâche planifiée la reprend.
// Ordre fixe : prendre la ligne et réserver le budget (une transaction), appeler le modèle (aucune transaction ouverte), écrire le résultat et le coût (une transaction).

export const ESSAIS_MAX = 3;
/** Plus long que le délai du modèle et ses reprises : après, le passage est mort. */
const PERIME = sql`now() - interval '4 minutes'`;
export type CodeTache = CodeIA | "budget" | "ferme" | "nom" | "manque" | "interrompu" | "cours";
/** Ces échecs peuvent passer : on recommence. Les autres sont définitifs. */
const PASSAGERS: readonly CodeTache[] = ["surcharge", "service", "delai", "reponse"];

export interface OptionsTache {
  notions?: string[];
  minutes?: 10 | 20;
  /** Période du quota pris, pour le rendre. Absente : rien n'a été pris. */
  quota?: string;
  reserve?: number;
  /** La personne n'a pas choisi la matière : l'analyse la propose. */
  matiere?: boolean;
}
const lireOptions = (v: Record<string, unknown>): OptionsTache => ({
  notions: Array.isArray(v.notions) ? v.notions.filter((x): x is string => typeof x === "string").slice(0, 8) : [],
  minutes: v.minutes === 20 ? 20 : 10,
  quota: typeof v.quota === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.quota) ? v.quota : undefined,
  reserve: typeof v.reserve === "number" ? v.reserve : undefined,
  matiere: v.matiere === true,
});

interface Travail {
  id: string;
  essai: number;
  userId: string;
  cours: string;
  genre: "analyse" | "proposition";
  type: TypeJeu | null;
  demande: Demande;
  jeu: DemandeJeu | null;
  alerte: number | null;
  chercherMatiere: boolean;
}
const j = t.aiJobs;
const sansReserve = sql`${j.options} - 'reserve'`;

/** Marque l'échec et rend le quota, dans la même transaction : l'un ne va jamais sans l'autre. */
async function echouer(tx: Tx, x: { id: string; userId: string; courseId: string | null; kind: string; options: Record<string, unknown> }, code: CodeTache) {
  const fait = await tx.update(j).set({ status: "echec", errorCode: code, finishedAt: sql`now()`, options: sql`${j.options} - 'reserve' - 'quota'` }).where(and(eq(j.id, x.id), inArray(j.status, ["attente", "en_cours"]))).returning({ id: j.id });
  if (!fait.length) return;
  const { quota } = lireOptions(x.options);
  if (quota) await rendreQuota(tx, { userId: x.userId, compteur: "jeu_ia", periode: quota });
  if (x.kind === "analyse" && x.courseId) await tx.update(t.courses).set({ status: "echec", updatedAt: sql`now()` }).where(eq(t.courses.id, x.courseId));
}

async function prendre(tx: Tx, id: string, modele: Modele | null): Promise<Travail | "rien" | "echec"> {
  const [x] = await tx
    .select()
    .from(j)
    .where(and(eq(j.id, id), inArray(j.kind, ["analyse", "proposition"]), or(eq(j.status, "attente"), and(eq(j.status, "en_cours"), lt(j.startedAt, PERIME)))))
    .for("update", { skipLocked: true });
  if (!x) return "rien";
  const o = lireOptions(x.options);
  // Un passage coupé a peut-être coûté : sa réservation devient une dépense. Mieux vaut compter trop que pas assez.
  if (x.status === "en_cours" && o.reserve && modele) await tx.insert(t.aiUsage).values({ jobId: x.id, provider: modele.reglages.fournisseur, model: modele.reglages.modele, costMillicents: o.reserve });
  const rate = async (code: CodeTache) => {
    await echouer(tx, x, code);
    return "echec" as const;
  };
  if (!modele) return rate("ferme");
  if (x.tries >= ESSAIS_MAX) return rate("interrompu");
  const [c] = x.courseId ? await tx.select().from(t.courses).where(and(eq(t.courses.id, x.courseId), isNull(t.courses.deletedAt))) : [];
  if (!c || (x.kind === "proposition" && !estType(x.templateSlug))) return rate("cours");
  const phrases = (await tx.select({ p: t.courseSentences.body }).from(t.courseSentences).where(eq(t.courseSentences.courseId, c.id)).orderBy(asc(t.courseSentences.position))).map((p) => p.p);
  if (!phrases.length) return rate("cours");
  const regles = await lireRegles(tx);
  const prenoms = await prenomsAutour(tx, x.userId);
  // Dernière vérification avant l'envoi : la classe a pu changer depuis le dépôt. Le titre ne part pas.
  if (contientNom(phrases, { prenoms })) return rate("nom");
  const ctx: Contexte = { phrases, ecartees: consignes(phrases), annee: c.grade, prenoms, liberte: regles.liberte };
  const demande: Demande = { ctx, cadrage: { matiere: c.subject, annee: c.grade, programme: regles.programme, liberte: regles.liberte } };
  const type = estType(x.templateSlug) ? x.templateSlug : null;
  const jeu = type ? { type, notions: o.notions ?? [], minutes: o.minutes ?? 10 } : null;
  const envoi = reglesDe(demande.cadrage) + (jeu ? demandeJeu(jeu, ctx) : demandeAnalyse(ctx));
  // Le pire des cas : la réponse la plus longue, et une reprise de l'AI SDK.
  const reserve = coutDe(modele.reglages, jetonsEstimes(envoi) * 2, SORTIE_MAX * 2);
  const place = await reserver(tx, x.id, reserve, regles);
  if (!place.ok) return rate("budget");
  await tx.update(j).set({ status: "en_cours", tries: x.tries + 1, startedAt: sql`now()`, errorCode: null, options: { ...x.options, reserve } }).where(eq(j.id, x.id));
  return { id: x.id, essai: x.tries + 1, userId: x.userId, cours: c.id, genre: x.kind as Travail["genre"], type, demande, jeu, alerte: place.alerte, chercherMatiere: o.matiere === true };
}

/** Ne touche la ligne que si ce passage la tient encore : un passage trop lent, déjà repris, n'écrit rien d'autre que son coût. */
const tenue = (w: Travail) => and(eq(j.id, w.id), eq(j.status, "en_cours"), eq(j.tries, w.essai));
const payer = (tx: Tx, w: Travail, m: Modele, n: Jetons) => tx.insert(t.aiUsage).values({ jobId: w.id, provider: m.reglages.fournisseur, model: m.reglages.modele, inputTokens: n.entree, outputTokens: n.sortie, costMillicents: coutDe(m.reglages, n.entree, n.sortie) });

export type Issue = "fait" | "echec" | "reprendre" | "rien";
/** Joue une tâche. Deux appels en même temps : un seul la prend. */
export async function executer(id: string, modele: Modele | null = modeleCourant()): Promise<Issue> {
  const ouvert = modele && !(await estArrete("ia")) ? modele : null;
  const w = await avecSysteme("prise d'une tâche de l'IA", (tx) => prendre(tx, id, ouvert));
  if (typeof w === "string") return w;
  if (!ouvert) return "rien";
  if (w.alerte !== null) await prevenir(w.alerte);
  try {
    if (w.jeu) {
      const { sortie, jetons } = await ouvert.proposer({ ...w.demande, jeu: w.jeu });
      const { type } = w.jeu;
      const p = controler(type, sortie, w.demande.ctx, () => uuidV7());
      const assez = p.lignes.length >= BORNES_IA[type].min && (type !== "tri" || p.etals.length >= 2);
      const result: ResultatJeu = { ...p, premiere: { proposees: p.lignes.length + p.refus.length, refusees: p.refus.length } };
      await avecSysteme("résultat d'une tâche de l'IA", async (tx) => {
        await payer(tx, w, ouvert, jetons);
        const [x] = await tx.select().from(j).where(tenue(w)).for("update");
        if (!x) return;
        if (assez) await tx.update(j).set({ status: "pret", result: { ...result }, options: sansReserve, finishedAt: sql`now()` }).where(eq(j.id, x.id));
        else {
          // Rien n'est inventé pour finir le compte : la proposition est refusée, et le quota rendu.
          await tx.update(j).set({ fit: "informations_manquantes", result: { ...result } }).where(eq(j.id, x.id));
          await echouer(tx, x, "manque");
        }
      });
      return assez ? "fait" : "echec";
    }
    const { sortie, jetons } = await ouvert.analyser(w.demande);
    const result = trier(sortie, w.demande.ctx);
    await avecSysteme("résultat d'une tâche de l'IA", async (tx) => {
      await payer(tx, w, ouvert, jetons);
      const fait = await tx.update(j).set({ status: "pret", result: { ...result }, options: sansReserve, finishedAt: sql`now()` }).where(tenue(w)).returning({ id: j.id });
      if (fait.length) await tx.update(t.courses).set({ status: "pret", updatedAt: sql`now()`, ...(w.chercherMatiere ? { subject: sortie.matiere } : {}) }).where(eq(t.courses.id, w.cours));
    });
    return "fait";
  } catch (e) {
    const code: CodeTache = e instanceof ErreurIA ? e.code : "service";
    // Un code et un nom d'erreur : jamais un message, il peut citer le cours.
    console.error(`IA : tâche en échec (${code})`, e instanceof ErreurIA ? "" : e instanceof Error ? e.name : "");
    return avecSysteme("échec d'une tâche de l'IA", async (tx): Promise<Issue> => {
      if (e instanceof ErreurIA && e.jetons) await payer(tx, w, ouvert, e.jetons);
      const [x] = await tx.select().from(j).where(tenue(w)).for("update");
      if (!x) return "rien";
      if (PASSAGERS.includes(code) && w.essai < ESSAIS_MAX) {
        await tx.update(j).set({ status: "attente", errorCode: code, options: sansReserve }).where(eq(j.id, x.id));
        return "reprendre";
      }
      await echouer(tx, x, code);
      return "echec";
    });
  }
}
/** Une tâche, avec ses reprises rapprochées. Ce qui reste en attente revient à la tâche planifiée. */
export async function mener(id: string, modele?: Modele | null, attendre = 1500): Promise<Issue> {
  for (let n = 1; ; n++) {
    const r = await executer(id, modele);
    if (r !== "reprendre" || n >= ESSAIS_MAX) return r;
    await new Promise((f) => setTimeout(f, attendre * n));
  }
}

/** Contrôles de l'analyse : une notion sans phrase source exacte disparaît, une note trop belle redescend. */
export function trier(s: SortieAnalyse, ctx: Contexte): ResultatAnalyse {
  const notions: ResultatAnalyse["notions"] = [];
  for (const n of s.notions) {
    const source = ctx.phrases[n.phrase - 1];
    const titre = n.titre.replace(/[\p{C}<>]/gu, "").trim();
    if (!source || !titre || ctx.ecartees.includes(n.phrase) || !estSource(n.citation, source) || motInterdit(titre, source) || contientNom([titre], { prenoms: ctx.prenoms })) continue;
    if (!notions.some((x) => x.titre.toLowerCase() === titre.toLowerCase())) notions.push({ id: `n${notions.length + 1}`, titre, phrase: n.phrase, source, garde: true });
  }
  const horsSujet = !s.utilisable;
  const types = Object.fromEntries(
    TYPES.map((type) => {
      const x = s.types.find((y) => y.type === type);
      const fit = horsSujet || !x || x.note === "informations_manquantes" || impossible(type, ctx) ? 0 : x.note === "tres_adapte" ? 2 : 1;
      const raison = (x?.raison ?? "").replace(/[\p{C}<>]/gu, "").trim();
      return [type, { fit, raison: motInterdit(raison) || contientNom([raison], { prenoms: ctx.prenoms }) || (fit === 0 && x?.note !== "informations_manquantes") ? "" : raison }];
    }),
  ) as ResultatAnalyse["types"];
  return { notions, types, ecartees: [...ctx.ecartees], horsSujet };
}

/** L'équipe est prévenue quand le seuil est passé. Une même alerte ne revient pas avant une heure. */
const prevenir = (p: number) => alerter({ genre: "incident", details: { sujet: "budget-ia", pourcent: p } }).then(
  () => undefined,
  () => console.error("Alerte de budget IA : envoi impossible"),
);

/** Tâche planifiée : reprend ce qui attend et ce qui a été coupé. */
export async function reprendre(max = 5): Promise<{ reprises: number; faites: number; echecs: number }> {
  const l = await avecSysteme("tâches de l'IA à reprendre", (tx) =>
    tx.select({ id: j.id }).from(j).where(and(inArray(j.kind, ["analyse", "proposition"]), or(and(eq(j.status, "attente"), lt(j.createdAt, sql`now() - interval '1 minute'`)), and(eq(j.status, "en_cours"), lt(j.startedAt, PERIME))))).orderBy(asc(j.createdAt)).limit(max),
  );
  const r = { reprises: l.length, faites: 0, echecs: 0 };
  for (const x of l) {
    const i = await executer(x.id);
    if (i === "fait") r.faites++;
    if (i === "echec") r.echecs++;
  }
  return r;
}
