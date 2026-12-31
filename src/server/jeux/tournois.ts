import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { t, type Tx } from "@/server/db";
import type { Qui } from "@/server/eleve/commun";

// L'inscription d'un élève à un tournoi. La base ne lui montre que la sienne.

/** Cinq minutes, un seul essai (ElvFinale). */
export const FINALE_MS = 5 * 60_000;
export const graineFinale = (ligue: string) => `finale:${ligue}`;

const [x, g, e] = [t.tournaments, t.leagues, t.tournamentEntries];
/** L'accord du parent n'est pas lu ici : la base le revérifie à l'inscription et à chaque partie, et refuse elle-même. */
export async function lireInscription(tx: Tx, { eleveId }: Qui, tournoi: string) {
  const [i] = await tx
    .select({ id: e.id, ligue: g.id, annee: g.grade, pseudo: e.pseudo, finaliste: e.finalist, prete: e.readyAt, controle: e.checkStatus, nom: x.name, jeu: x.gameId, classe: x.classId, affichage: x.display, etat: x.status, debut: x.startsAt, fin: x.endsAt, finale: x.finalAt })
    .from(e)
    .innerJoin(g, eq(g.id, e.leagueId))
    .innerJoin(x, eq(x.id, g.tournamentId))
    .where(and(eq(x.id, tournoi), eq(e.studentId, eleveId)));
  return i ? { ...i, refuse: i.controle === "refuse" } : null;
}
export type Inscription = NonNullable<Awaited<ReturnType<typeof lireInscription>>>;

/** `null` : une partie ordinaire. L'âge vient de l'horloge de la base, comme le début de la partie. */
export async function laFinale(tx: Tx, p: { id: string; studentId: string; tournamentId: string | null }): Promise<{ ligue: string; age: number } | null> {
  if (!p.tournamentId) return null;
  const a = t.attempts;
  const [f] = await tx
    .select({ ligue: g.id, age: sql<number>`(extract(epoch from now() - ${a.startedAt}) * 1000)::float8` })
    .from(a)
    .innerJoin(x, eq(x.id, a.tournamentId))
    .innerJoin(g, eq(g.tournamentId, x.id))
    .innerJoin(e, and(eq(e.leagueId, g.id), eq(e.studentId, p.studentId)))
    .where(and(eq(a.id, p.id), gte(a.startedAt, x.finalAt)));
  return f ?? null;
}
