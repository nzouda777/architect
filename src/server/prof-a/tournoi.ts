import "server-only";
import { randomInt } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { TournoiVue } from "@/ecrans/prof-a/PrfTournoi/PrfTournoi";
import { ajouterJours, aToronto, ecrireJour, jourIso, lundiDe } from "@/i18n/dates-prof";
import { t, uuidV7, type Tx } from "@/server/db";
import { accordActuel, courte, type MaClasse, type Qui } from "./commun";
import { jeuxPrets } from "./defis";

const inscrits = (tx: Tx, classe: string) =>
  tx
    .select({ id: t.students.id, annee: t.students.grade, pseudo: t.students.pseudo, accord: accordActuel("tournois") })
    .from(t.students)
    .innerJoin(t.enrollments, and(eq(t.enrollments.studentId, t.students.id), eq(t.enrollments.classId, classe), isNull(t.enrollments.leftAt)));

export async function formulaireTournoi(tx: Tx, qui: Qui, classe: MaClasse, classes: readonly MaClasse[], maintenant: Date): Promise<TournoiVue> {
  const eleves = await inscrits(tx, classe.id);
  const participants = eleves.filter((e) => e.accord === true).length;
  // La semaine d'après la prochaine : le temps de prévenir la classe.
  const lundi = ajouterJours(lundiDe(jourIso(maintenant)), 14);
  return {
    classes: classes.map(courte),
    classe: courte(classe),
    jeux: (await jeuxPrets(tx, qui, classe.annee)).map(({ id, nom }) => ({ id, nom })),
    debut: ecrireJour(aToronto(lundi, 8)),
    fin: ecrireJour(aToronto(ajouterJours(lundi, 4), 16)),
    participants,
    autres: eleves.length - participants,
  };
}

const NOMS = ["Renard", "Castor", "Hibou", "Loutre", "Caribou", "Lynx", "Huard", "Harfang", "Béluga", "Faucon", "Marmotte", "Orignal"] as const;
const QUALITES = ["rapide", "calme", "agile", "habile", "brave", "tranquille", "solide", "sage", "leste"] as const;
/** Jamais le prénom. Un pseudo déjà choisi par l'élève est gardé. */
function pseudos(eleves: readonly { pseudo: string | null }[]): string[] {
  const pris = new Set<string>();
  return eleves.map((e) => {
    let nom = e.pseudo ?? "";
    for (let essai = 0; !nom || pris.has(nom.toLowerCase()); essai++) nom = `${NOMS[randomInt(NOMS.length)]} ${QUALITES[randomInt(QUALITES.length)]}${essai > 5 ? ` ${randomInt(10, 100)}` : ""}`;
    pris.add(nom.toLowerCase());
    return nom;
  });
}

export async function creerTournoi(tx: Tx, qui: Qui, classe: { id: string; nom: string }, v: { jeu: string; debut: Date; fin: Date; affichage: "trois_premiers" | "equipes" | "aucun" }, maintenant: Date): Promise<{ etat: "cree" } | { etat: "personne" } | { etat: "jeu" }> {
  const jeu = (await jeuxPrets(tx, qui, null, v.jeu)).find((j) => j.id === v.jeu);
  if (!jeu) return { etat: "jeu" };
  const eleves = (await inscrits(tx, classe.id)).filter((e) => e.accord === true);
  if (eleves.length < 2) return { etat: "personne" };
  const id = uuidV7();
  // Une classe ne donne jamais de bourse : un badge seulement (la base le refuse aussi).
  await tx.insert(t.tournaments).values({ id, name: `${jeu.nom}, ${classe.nom}`.slice(0, 120), gameId: jeu.id, classId: classe.id, createdBy: qui.userId, display: v.affichage, reward: "badge", status: v.debut <= maintenant ? "ouvert" : "programme", startsAt: v.debut, endsAt: v.fin });
  const ligues = [...new Set(eleves.map((e) => e.annee))].map((grade) => ({ id: uuidV7(), tournamentId: id, grade }));
  await tx.insert(t.leagues).values(ligues);
  const noms = pseudos(eleves);
  await tx.insert(t.tournamentEntries).values(eleves.map((e, i) => ({ leagueId: ligues.find((l) => l.grade === e.annee)!.id, studentId: e.id, pseudo: noms[i]! })));
  return { etat: "cree" };
}
