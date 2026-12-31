import "server-only";
import { randomInt } from "node:crypto";
import { and, asc, desc, eq, gt, gte, isNull, lte, sql } from "drizzle-orm";
import type { DonneesFinale } from "@/ecrans/eleve/ElvFinale/ElvFinale";
import type { DonneesTitre } from "@/ecrans/eleve/ElvTitre/ElvTitre";
import type { DonneesTournoi, LigneClassement } from "@/ecrans/eleve/ElvTournoi/ElvTournoi";
import { cheminJeu } from "@/ecrans/eleve/jeux";
import { heureCourte, jourMois } from "@/i18n/dates-prof";
import { route } from "@/routes";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { lireInscription, type Inscription } from "@/server/jeux/tournois";
import { estArrete } from "@/server/securite/drapeaux";
import { instantLocal, lundiDe, momentLocal } from "@/server/temps-de-jeu";
import { lireEleve, type Qui } from "./commun";
import { moisCourant } from "./titres";

// Les tournois d'un élève. Un nom de jeu et des points, jamais un prénom ni un identifiant.
// L'accord du parent n'est jamais lu ici, ni dit : c'est la base qui accepte ou refuse, et un refus se montre comme « rien pour l'instant ».

const [x, g, e, a] = [t.tournaments, t.leagues, t.tournamentEntries, t.attempts];
const JOUR = 86_400_000;
/** Un tournoi fini reste visible le temps d'en lire le résultat. */
const RESTE_VISIBLE = 31 * JOUR;
const PREMIERS = 6;

/** Mes tournois à montrer, celui où l'on joue d'abord, puis le plus récent. */
async function mesTournois(tx: Tx, { eleveId }: Qui, ici: Date) {
  const l = await tx
    .select({ id: x.id, nom: x.name, etat: x.status, debut: x.startsAt, fin: x.endsAt, classe: x.classId })
    .from(e)
    .innerJoin(g, eq(g.id, e.leagueId))
    .innerJoin(x, eq(x.id, g.tournamentId))
    .where(and(eq(e.studentId, eleveId), lte(x.startsAt, ici), gt(x.endsAt, new Date(ici.getTime() - RESTE_VISIBLE))))
    .orderBy(desc(x.endsAt), asc(x.name), asc(x.id));
  const ouvert = (y: (typeof l)[number]) => Number(y.etat === "ouvert" && y.fin >= ici);
  return l.filter((y) => y.etat !== "brouillon").sort((m, n) => ouvert(n) - ouvert(m) || Number(m.classe !== null) - Number(n.classe !== null));
}

async function classement(tx: Tx, ligue: string, debut: Date, fin: Date, limite: number): Promise<{ rang: number; pseudo: string; points: number; moi: boolean }[]> {
  const r = await tx.execute<{ rang: string; pseudo: string; points: string; moi: boolean }>(sql`select rang, pseudo, points, moi from app.classement(${ligue}::uuid, ${debut.toISOString()}::timestamptz, ${fin.toISOString()}::timestamptz, ${limite})`);
  return r.rows.map((l) => ({ rang: Number(l.rang), pseudo: l.pseudo, points: Number(l.points), moi: l.moi }));
}
/** Au-delà des premiers, l'élève voit ses points et son nom, pas son rang. */
const doux = (montres: number) => (l: { rang: number; pseudo: string; points: number; moi: boolean }): LigneClassement => ({ ...l, rang: l.rang <= montres ? l.rang : null });

const jourDe = (jour: string) => instantLocal(jour, 0);
function periodes(ici: Date) {
  const { jour } = momentLocal(ici);
  const annee = Number(jour.slice(0, 4)) - (Number(jour.slice(5, 7)) < 8 ? 1 : 0);
  return { semaine: jourDe(lundiDe(ici)), mois: jourDe(`${jour.slice(0, 7)}-01`), annee: jourDe(`${annee}-08-01`) };
}

export async function lireTournoi(tx: Tx, qui: Qui, voulu?: string): Promise<DonneesTournoi> {
  const ici = maintenant();
  const eleve = await lireEleve(tx, qui);
  const miens = (await estArrete("tournois")) ? [] : await mesTournois(tx, qui, ici);
  const choisi = miens.find((m) => m.id === voulu) ?? miens[0];
  const i = choisi && (await lireInscription(tx, qui, choisi.id));
  if (!i) return { eleve, tournoi: null };
  const [j] = await tx.select({ modele: t.games.templateSlug }).from(t.games).where(eq(t.games.id, i.jeu));
  const ouvert = i.etat === "ouvert" && ici <= i.fin;
  const montres = i.classe && i.affichage === "trois_premiers" ? 3 : PREMIERS;
  const demain = new Date(ici.getTime() + JOUR);
  let classements: Record<"semaine" | "mois" | "annee", LigneClassement[]> | null = null;
  let ensemble = 0;
  if (i.classe && i.affichage !== "trois_premiers") ensemble = (await classement(tx, i.ligue, i.debut, demain, 50)).reduce((n, l) => n + l.points, 0);
  else {
    const p = periodes(ici);
    const lire = async (debut: Date) => (await classement(tx, i.ligue, debut, demain, montres)).map(doux(montres));
    classements = { semaine: await lire(p.semaine), mois: await lire(p.mois), annee: await lire(p.annee) };
  }
  const id = choisi.id;
  return {
    eleve,
    titre: (await lireTitre(tx, qui)) !== null,
    tournoi: {
      id,
      nom: i.nom,
      annee: i.annee,
      classements,
      ensemble,
      jouer: j && ouvert && !i.refuse && (i.finale === null || ici < i.finale) ? cheminJeu(j.modele, { tournoi: id }) : null,
      finale: i.finale && !i.classe && ouvert ? { date: jourMois(i.finale), vers: `${route("ElvFinale")}?tournoi=${id}`, finaliste: i.finaliste && !i.refuse } : null,
      pseudo: i.pseudo,
      refuse: i.refuse,
      fini: !ouvert,
      autres: miens.filter((m) => m.id !== id).map(({ id, nom }) => ({ id, nom })),
    },
  };
}

// ---------------------------------------------------------------- S'inscrire

const simple = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const code = (err: unknown): string | null => {
  for (let y = err; y && typeof y === "object"; y = "cause" in y ? y.cause : undefined) if ("code" in y && typeof y.code === "string" && /^[0-9A-Z]{5}$/.test(y.code)) return y.code;
  return null;
};
const ESSAIS = 12;

/**
 * Cherche un tournoi public de l'année de l'élève et l'y inscrit. « rien » : aucun tournoi, ou pas d'accord. La réponse ne les distingue pas.
 * Un nom de jeu déjà pris dans la ligue reçoit un numéro, pour ce tournoi seulement : le nom choisi par l'élève ne change pas.
 */
export async function trouver(tx: Tx, qui: Qui): Promise<{ etat: "inscrit" | "rien" | "nom" }> {
  const s = t.students;
  // Deux onglets : la ligne de l'élève sert de verrou.
  const [moi] = await tx.select({ prenom: s.firstName, annee: s.grade, pseudo: s.pseudo }).from(s).where(eq(s.id, qui.eleveId)).for("update");
  if (!moi) throw new Error("Élève introuvable après le contrôle");
  if (await estArrete("tournois")) return { etat: "rien" };
  if (!moi.pseudo || simple(moi.pseudo).includes(simple(moi.prenom))) return { etat: "nom" };
  const ici = maintenant();
  const ligues = await tx.select({ id: g.id }).from(g).innerJoin(x, eq(x.id, g.tournamentId)).where(and(isNull(x.classId), eq(x.status, "ouvert"), lte(x.startsAt, ici), gte(x.endsAt, ici), eq(g.grade, moi.annee))).orderBy(asc(x.startsAt), asc(x.id));
  let inscrit = false;
  for (const l of ligues) {
    for (let n = 0; n < ESSAIS; n++) {
      const nom = n ? `${moi.pseudo}-${randomInt(2, 100 * 10 ** Math.floor(n / 4))}` : moi.pseudo;
      try {
        // Un point de reprise par essai : un refus de la base ne perd pas la transaction.
        await tx.transaction(async (essai) => {
          if (n) await essai.update(s).set({ pseudo: nom }).where(eq(s.id, qui.eleveId));
          await essai.execute(sql`select app.inscrire_tournoi(${l.id}::uuid)`);
          if (n) await essai.update(s).set({ pseudo: moi.pseudo }).where(eq(s.id, qui.eleveId));
        });
        inscrit = true;
        break;
      } catch (err) {
        if (code(err) === "23514") return { etat: "rien" };
        if (code(err) !== "23505") throw err;
      }
    }
  }
  return { etat: inscrit ? "inscrit" : "rien" };
}

// ---------------------------------------------------------------- Finale

const MOIS_DE = (d: Date) => {
  const mois = new Intl.DateTimeFormat("fr-CA", { month: "long", timeZone: "America/Toronto" }).format(d);
  return /^[aeiouéâ]/i.test(mois) ? `d'${mois}` : `de ${mois}`;
};
/** Le tournoi demandé, sinon celui dont la finale est la plus proche. `null` : aucune finale pour cet élève. */
export async function lireFinale(tx: Tx, qui: Qui, voulu: string | undefined, texte: (cle: "le" | "ouverte" | "finie", v?: { date: string; heure: string }) => string): Promise<DonneesFinale | null> {
  if (await estArrete("tournois")) return null;
  const ici = maintenant();
  let i: Inscription | null = null;
  let id = "";
  for (const m of await mesTournois(tx, qui, ici)) {
    if (voulu && m.id !== voulu) continue;
    const y = await lireInscription(tx, qui, m.id);
    if (y?.finale && !y.classe) {
      [i, id] = [y, m.id];
      break;
    }
  }
  if (!i?.finale) return null;
  const finale = i.finale;
  const presence = await tx.execute<{ finalistes: string; presents: string }>(sql`select finalistes, presents from app.finale_presence(${i.ligue}::uuid)`);
  const [p] = await tx.select({ etat: a.status }).from(a).where(and(eq(a.studentId, qui.eleveId), eq(a.tournamentId, id), gte(a.startedAt, finale))).limit(1);
  const [j] = await tx.select({ modele: t.games.templateSlug }).from(t.games).where(eq(t.games.id, i.jeu));
  const ouverte = i.etat === "ouvert" && ici >= finale && ici <= i.fin;
  const etat = p ? (p.etat === "en_cours" && ouverte ? "en_cours" : "faite") : ici < finale ? "avant" : ouverte ? "ouverte" : "fermee";
  const heure = heureCourte(finale);
  return {
    eleve: await lireEleve(tx, qui),
    mois: MOIS_DE(finale),
    nom: i.nom,
    annee: i.annee,
    depart: ici < finale ? texte("le", { date: jourMois(finale), heure }) : texte(ouverte ? "ouverte" : "finie"),
    finalistes: Number(presence.rows[0]?.finalistes ?? 0),
    presents: Number(presence.rows[0]?.presents ?? 0),
    reel: { tournoi: id, etat, finaliste: i.finaliste && !i.refuse, prete: i.prete !== null, dansMs: ici < finale ? finale.getTime() - ici.getTime() : null, jouer: j ? cheminJeu(j.modele, { tournoi: id, finale: "1" }) : route("ElvTournoi"), heure },
  };
}

/** « Je suis là », pour un finaliste. Un élève ne signale que lui-même. */
export async function signalerFinaliste(tx: Tx, qui: Qui, tournoi: string): Promise<boolean> {
  const i = await lireInscription(tx, qui, tournoi);
  if (!i?.finaliste || i.refuse || i.etat !== "ouvert") return false;
  await tx.update(e).set({ readyAt: sql`coalesce(${e.readyAt}, now())` }).where(and(eq(e.id, i.id), eq(e.studentId, qui.eleveId)));
  return true;
}
export const estInscrit = async (tx: Tx, tournoi: string, qui: Qui): Promise<boolean> => (await lireInscription(tx, qui, tournoi)) !== null;

// ---------------------------------------------------------------- Titre

/** Le titre du mois. La tâche des ligues ne le donne qu'après la vérification d'une personne. */
export async function lireTitre(tx: Tx, qui: Qui): Promise<DonneesTitre | null> {
  const y = t.titles;
  const [r] = await tx.select({ titre: y.label, mois: y.period, prix: x.reward }).from(y).leftJoin(x, eq(x.id, y.tournamentId)).where(and(eq(y.studentId, qui.eleveId), eq(y.period, moisCourant(maintenant())))).orderBy(desc(y.awardedAt)).limit(1);
  return r ? { eleve: await lireEleve(tx, qui), titre: r.titre, mois: r.mois.replace(/ \d{4}$/, ""), bourse: r.prix === "bourse" } : null;
}
