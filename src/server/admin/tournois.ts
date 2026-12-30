import "server-only";
import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { DonneesScores } from "@/ecrans/admin/AdmScores/AdmScores";
import { ANNEES_TOURNOI, type DonneesTournoi } from "@/ecrans/admin/AdmTournoi/annees";
import { jourMois } from "@/i18n/dates-admin";
import { ajouterJours, aToronto, ecrireJour, jourIso, jourSemaine } from "@/i18n/dates-prof";
import type { Adulte } from "@/server/acces/identite";
import { t, uuidV7, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { modeleActif } from "@/server/modeles";
import { versionRelue } from "@/server/prof-b/biblio";

// Les tournois publics : un par année scolaire, avec un jeu d'Architect. Ceux d'une classe sont dans `prof-a/tournoi.ts`.

const [x, g, e] = [t.tournaments, t.leagues, t.tournamentEntries];
/** La finale s'ouvre à 14 h et se joue jusqu'à la fin de la journée. */
export const HEURE_FINALE = 14;
const jeuxOfficiels = (tx: Tx) => and(isNull(t.games.ownerId), eq(t.games.status, "pret"), isNull(t.games.deletedAt), versionRelue(tx), modeleActif(tx));

/** Au départ : du premier lundi au dernier jour du mois suivant. */
export async function formulaireTournoiPublic(tx: Tx): Promise<DonneesTournoi> {
  const premier = `${ajouterJours(`${jourIso(maintenant()).slice(0, 7)}-01`, 32).slice(0, 7)}-01`;
  const lundi = ajouterJours(premier, (8 - jourSemaine(premier)) % 7);
  const dernier = ajouterJours(`${ajouterJours(premier, 32).slice(0, 7)}-01`, -1);
  const jeux = await tx.select({ id: t.games.id, nom: t.games.title, annee: t.games.grade }).from(t.games).where(jeuxOfficiels(tx)).orderBy(asc(t.games.title), asc(t.games.id)).limit(300);
  const mois = new Intl.DateTimeFormat("fr-CA", { month: "long", timeZone: "UTC" }).format(new Date(`${premier}T12:00:00Z`));
  return { depart: { mois, annee: "4", debut: ecrireJour(aToronto(lundi, 12)), finale: ecrireJour(aToronto(dernier, 12)) }, jeux: jeux.filter((j) => j.annee === null || (ANNEES_TOURNOI as readonly string[]).includes(String(j.annee))) };
}

export interface TournoiVoulu {
  nom: string;
  annee: number;
  jeu: string;
  debut: Date;
  finale: Date;
  recompense: "badge" | "bourse";
}
export async function programmerTournoi(tx: Tx, qui: Adulte, d: TournoiVoulu) {
  // Aucun écran n'enregistre encore d'avis juridique : une bourse est donc toujours refusée. La base la refuse aussi.
  if (d.recompense === "bourse") return { etat: "avis" as const };
  const [jeu] = await tx.select({ id: t.games.id }).from(t.games).where(and(eq(t.games.id, d.jeu), jeuxOfficiels(tx), or(isNull(t.games.grade), eq(t.games.grade, d.annee))));
  if (!jeu) return { etat: "jeu" as const };
  const id = uuidV7();
  await tx.insert(x).values({ id, name: d.nom, gameId: jeu.id, createdBy: qui.userId, reward: "badge", status: d.debut <= maintenant() ? "ouvert" : "programme", startsAt: d.debut, finalAt: d.finale, endsAt: aToronto(jourIso(d.finale), 23, 59) });
  await tx.insert(g).values({ tournamentId: id, grade: d.annee });
  return { etat: "cree" as const, id };
}

// ---------------------------------------------------------------- Scores à vérifier

const ENTREES_MAX = 200;
export async function lireScores(tx: Tx, id: string): Promise<DonneesScores> {
  const [y] = await tx.select({ nom: x.name, etat: x.status, debut: x.startsAt, fin: x.endsAt, finale: x.finalAt }).from(x).where(and(eq(x.id, id), isNull(x.classId)));
  if (!y) throw new Error("Tournoi introuvable après le contrôle");
  const fini = y.etat === "termine";
  const ligues = await tx.select({ id: g.id, annee: g.grade }).from(g).where(eq(g.tournamentId, id)).orderBy(asc(g.grade));
  const entrees = ligues.length
    ? await tx
        .select({ id: e.id, ligue: e.leagueId, pseudo: e.pseudo, finaliste: e.finalist, etat: e.checkStatus, raison: e.checkReason })
        .from(e)
        .where(and(inArray(e.leagueId, ligues.map((z) => z.id)), or(inArray(e.checkStatus, ["a_verifier", "valide", "refuse"]), fini ? eq(e.finalist, true) : undefined)))
        .orderBy(sql`case ${e.checkStatus} when 'a_verifier' then 0 when 'ok' then 1 when 'valide' then 2 else 3 end`, asc(e.pseudo))
        .limit(ENTREES_MAX)
    : [];
  const rangs = new Map<string, { rang: number; points: number }>();
  for (const z of ligues) {
    if (!entrees.some((s) => s.ligue === z.id)) continue;
    const r = await tx.execute<{ rang: string; pseudo: string; points: string }>(sql`select rang, pseudo, points from app.classement(${z.id}::uuid, ${y.debut.toISOString()}::timestamptz, ${y.fin.toISOString()}::timestamptz, 50)`);
    for (const s of r.rows) rangs.set(`${z.id}|${s.pseudo}`, { rang: Number(s.rang), points: Number(s.points) });
  }
  const ici = maintenant();
  return {
    id,
    nom: y.nom,
    etat: y.etat,
    debut: jourMois(y.debut, ici),
    fin: jourMois(y.fin, ici),
    ligues: ligues.map((z) => ({ id: z.id, annee: z.annee, entrees: entrees.filter((s) => s.ligue === z.id).map((s) => ({ id: s.id, pseudo: s.pseudo, finaliste: s.finaliste, etat: s.etat, raison: s.raison, place: rangs.get(`${z.id}|${s.pseudo}`) ?? null, decidable: decidable(s.etat, s.finaliste, fini) })) })),
  };
}
/** Après la fin, une décision est définitive : un titre peut déjà être donné. Avant, un refus peut être levé. */
const decidable = (etat: string, finaliste: boolean, fini: boolean) => etat === "a_verifier" || (fini ? etat === "ok" && finaliste : etat === "refuse");

/** Une inscription d'un tournoi public. */
export const estInscription = async (tx: Tx, id: string): Promise<boolean> => (await tx.select({ id: e.id }).from(e).innerJoin(g, eq(g.id, e.leagueId)).innerJoin(x, eq(x.id, g.tournamentId)).where(and(eq(e.id, id), isNull(x.classId)))).length > 0;

export async function trancherScore(tx: Tx, d: { inscription: string; decision: "valide" | "refuse"; vu: "ok" | "a_verifier" | "refuse" }) {
  const [y] = await tx.select({ etat: e.checkStatus, finaliste: e.finalist, tournoi: x.status }).from(e).innerJoin(g, eq(g.id, e.leagueId)).innerJoin(x, eq(x.id, g.tournamentId)).where(eq(e.id, d.inscription));
  const fini = y?.tournoi === "termine";
  if (!y || y.etat !== d.vu || !decidable(y.etat, y.finaliste, fini)) return { etat: "deja" as const };
  // Pendant le tournoi, un score accepté redevient ordinaire : la finale, elle, sera vue par une personne avant tout titre.
  const apres = d.decision === "refuse" ? ("refuse" as const) : fini ? ("valide" as const) : ("ok" as const);
  if (apres === y.etat && !fini) return { etat: "deja" as const };
  const r = await tx.update(e).set({ checkStatus: apres, ...(apres === "ok" ? { checkReason: null } : {}) }).where(and(eq(e.id, d.inscription), eq(e.checkStatus, d.vu))).returning({ id: e.id });
  return r.length ? { etat: "fait" as const, decision: d.decision, avant: d.vu, apres } : { etat: "deja" as const };
}
