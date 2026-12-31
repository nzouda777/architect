import "server-only";
import { and, asc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import type { EquipesVue } from "@/ecrans/prof-a/PrfEquipes/PrfEquipes";
import { EQUIPE_MAX, EQUIPE_MIN, JEUX_EN_EQUIPE } from "@/jeux/equipe";
import { t, uuidV7, type Tx } from "@/server/db";
import { elevesDe, type Qui } from "./commun";
import { jeuxPrets } from "./defis";

// Les équipes d'un jeu. L'enseignant les forme : aucun élève n'en choisit ni n'en refuse un autre, et tous sont de sa classe.

const [e, m] = [t.teams, t.teamMembers];

/** Les jeux d'Architect seulement : la base ne montre pas encore à un élève le jeu privé de son enseignant quand il vient d'une équipe. */
async function jeuxPossibles(tx: Tx, qui: Qui, annee: number | null) {
  const prets = await jeuxPrets(tx, qui, annee);
  const l = prets.length ? await tx.select({ id: t.games.id }).from(t.games).where(and(isNull(t.games.ownerId), inArray(t.games.id, prets.map((j) => j.id)), inArray(t.games.templateSlug, [...JEUX_EN_EQUIPE]))) : [];
  const ids = new Set(l.map((x) => x.id));
  return prets.filter((j) => ids.has(j.id)).map(({ id, nom }) => ({ id, nom }));
}
/** Les équipes ouvertes de ce jeu. Un jeu retiré laisse des équipes sans jeu : elles partent avec les autres. */
const ouvertes = (classe: string, jeu: string) => and(eq(e.classId, classe), ne(e.status, "terminee"), or(eq(e.gameId, jeu), isNull(e.gameId)));

export async function lireEquipes(tx: Tx, qui: Qui, classe: { id: string; nom: string; annee: number | null }, voulu?: string): Promise<EquipesVue> {
  const jeux = await jeuxPossibles(tx, qui, classe.annee);
  const jeu = jeux.find((j) => j.id === voulu) ?? jeux[0] ?? null;
  const eleves = await elevesDe(tx, classe.id);
  const places = jeu ? await tx.select({ equipe: e.id, eleve: m.studentId }).from(e).innerJoin(m, eq(m.teamId, e.id)).where(ouvertes(classe.id, jeu.id)).orderBy(asc(e.createdAt), asc(e.id)) : [];
  const rangs = [...new Set(places.map((p) => p.equipe))];
  return { classe: { id: classe.id, nom: classe.nom }, jeux, jeu: jeu?.id ?? null, eleves: eleves.map((x) => ({ id: x.id, nom: x.nom, equipe: rangs.indexOf(places.find((p) => p.eleve === x.id)?.equipe ?? "") + 1 })) };
}

export type Forme = { etat: "forme"; equipes: number } | { etat: "jeu" | "taille" | "eleve" };
/** Remplace les équipes de ce jeu. Une équipe qui n'a pas changé garde sa place, ses phrases et sa partie. */
export async function formerEquipes(tx: Tx, qui: Qui, classe: { id: string; annee: number | null }, jeu: string, places: readonly { eleve: string; equipe: number }[]): Promise<Forme> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`equipes:${classe.id}`}, 0))`);
  if (!(await jeuxPossibles(tx, qui, classe.annee)).some((j) => j.id === jeu)) return { etat: "jeu" };
  const inscrits = new Set((await elevesDe(tx, classe.id)).map((x) => x.id));
  if (places.some((p) => !inscrits.has(p.eleve)) || new Set(places.map((p) => p.eleve)).size !== places.length) return { etat: "eleve" };
  const voulues = [...Map.groupBy(places.filter((p) => p.equipe > 0), (p) => p.equipe).values()].map((l) => l.map((p) => p.eleve).sort());
  if (voulues.some((l) => l.length < EQUIPE_MIN || l.length > EQUIPE_MAX)) return { etat: "taille" };

  const la = await tx.select({ equipe: e.id, eleve: m.studentId }).from(e).leftJoin(m, eq(m.teamId, e.id)).where(ouvertes(classe.id, jeu));
  const avant = [...Map.groupBy(la, (x) => x.equipe)].map(([id, l]) => ({ id, cle: l.map((x) => x.eleve ?? "").sort().join() }));
  const gardees = new Set(avant.filter((a) => voulues.some((v) => v.join() === a.cle)).map((a) => a.id));
  const finies = avant.filter((a) => !gardees.has(a.id)).map((a) => a.id);
  if (finies.length) await tx.delete(e).where(inArray(e.id, finies));
  const neuves = voulues.filter((v) => !avant.some((a) => a.cle === v.join())).map((eleves) => ({ id: uuidV7(), eleves }));
  if (neuves.length) {
    await tx.insert(e).values(neuves.map((n) => ({ id: n.id, classId: classe.id, gameId: jeu })));
    await tx.insert(m).values(neuves.flatMap((n) => n.eleves.map((studentId) => ({ teamId: n.id, classId: classe.id, studentId }))));
  }
  return { etat: "forme", equipes: voulues.length };
}
