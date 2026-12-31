import "server-only";
import { and, asc, desc, eq, gte, isNotNull, isNull, lt, lte, ne, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import type { DonneesAccueil } from "@/ecrans/fam/FamAccueil/FamAccueil";
import type { DonneesBilan } from "@/ecrans/fam/FamBilan/FamBilan";
import type { DonneesCompte } from "@/ecrans/fam/FamCompte/FamCompte";
import type { DonneesMessages } from "@/ecrans/fam/FamMessages/FamMessages";
import { DUREES_ECOLE, DUREES_FIN, HEURES_APRES, HEURES_AVANT, PROPOSITION, SANS_LIMITE } from "@/ecrans/fam/FamTemps/choix";
import type { DonneesTemps } from "@/ecrans/fam/FamTemps/FamTemps";
import { dateLongue, echeance, momentMessage } from "@/i18n/echeance";
import { initiales } from "@/i18n/initiales";
import { messages } from "@/messages";
import type { QuiAdulte } from "@/server/acces/cadre";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { titresJoues } from "@/server/eleve/titres";
import { dernierRecu, lireConversations, lireMessages } from "@/server/messages";
import { refusRecent } from "./tournois";
import { decalerJour, instantLocal, lireLimites, lundiDe } from "@/server/temps-de-jeu";

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "fam" });

export interface Enfant {
  id: string;
  prenom: string;
  initiale: string;
  annee: number;
}
/** Les enfants de la personne connectée, dans l'ordre où ils sont arrivés. Un compte en cours d'effacement n'y est plus. */
export async function mesEnfants(tx: Tx, moi: string): Promise<Enfant[]> {
  const [g, s] = [t.guardianships, t.students];
  return tx.select({ id: s.id, prenom: s.firstName, initiale: s.lastInitial, annee: s.grade }).from(g).innerJoin(s, eq(s.id, g.studentId)).where(and(eq(g.userId, moi), isNull(s.eraseBy))).orderBy(asc(s.createdAt), asc(s.firstName), asc(s.id));
}
/** Contrôle de ligne : cet enfant est le mien. */
export const estMonEnfant = async (tx: Tx, id: string, qui: { userId: string }): Promise<boolean> => (await mesEnfants(tx, qui.userId)).some((e) => e.id === id);

/** Ce que montre le cadre de chaque page. Sans `id` : le premier enfant. */
export async function cadreFamille(tx: Tx, qui: QuiAdulte, id?: string) {
  const enfants = await mesEnfants(tx, qui.userId);
  const e = id ? enfants.find((x) => x.id === id) : enfants[0];
  return { utilisateur: { nom: qui.nom, initiales: initiales(qui.nom) }, enfant: e && { id: e.id, prenom: e.prenom }, enfants };
}

// ---------------------------------------------------------------- La semaine

/** La dernière semaine finie, ou celle du bilan déjà envoyé le dimanche soir. */
async function lireSemaine(tx: Tx, eleveId: string) {
  const [w, p] = [t.weeklyReports, t.playTime];
  const ici = maintenant();
  const [r] = await tx.select().from(w).where(and(eq(w.studentId, eleveId), isNotNull(w.sentAt), lte(w.sentAt, ici))).orderBy(desc(w.weekStart)).limit(1);
  const passee = decalerJour(lundiDe(ici), -7);
  const debut = r && r.weekStart >= passee ? r.weekStart : passee;
  const fin = decalerJour(debut, 7);
  const jours = await tx.select({ jour: p.day, minutes: sql<number>`sum(${p.minutes})::int` }).from(p).where(and(eq(p.studentId, eleveId), eq(p.activity, "jeu"), gte(p.day, debut), lt(p.day, fin))).groupBy(p.day);
  return { debut, fin, rapport: r?.weekStart === debut ? r : null, jours: new Map(jours.map((j) => [j.jour, j.minutes])) };
}

/** Réussite par notion, en classe et à la maison ensemble, de la plus fragile à la plus solide. */
async function lireNotions(tx: Tx, eleveId: string) {
  const [s, p] = [t.skills, t.skillProgress];
  return tx.select({ cle: p.skillSlug, nom: s.name, taux: sql<number>`round(avg(${p.percent}))::int` }).from(p).innerJoin(s, eq(s.slug, p.skillSlug)).where(eq(p.studentId, eleveId)).groupBy(p.skillSlug, s.name, s.position).orderBy(sql`avg(${p.percent})`, s.position);
}
const ACQUIS = 75;

async function lireDefis(tx: Tx, eleveId: string, debut: string) {
  const [a, x] = [t.assignments, t.assignmentTargets];
  const ici = maintenant();
  // La règle d'accès ne rend que les défis ouverts ou terminés, jamais un brouillon.
  const l = await tx.select({ fini: x.completedAt, limite: a.dueAt, statut: a.status }).from(x).innerJoin(a, eq(a.id, x.assignmentId)).where(and(eq(x.studentId, eleveId), sql`coalesce(${a.dueAt}, ${ici}) >= ${instantLocal(debut, 0)}`));
  if (!l.length) return null;
  const reste = l.filter((d) => !d.fini && d.statut === "ouvert" && d.limite && d.limite > ici).sort((m, n) => m.limite!.getTime() - n.limite!.getTime());
  const quand = reste[0] ? echeance(reste[0].limite!, ici) : "";
  return { faits: l.filter((d) => d.fini).length, total: l.length, aRendre: reste.length ? { nombre: reste.filter((d) => echeance(d.limite!, ici) === quand).length, quand } : null };
}

export async function lireAccueil(tx: Tx, qui: QuiAdulte): Promise<DonneesAccueil> {
  const { enfants, ...cadre } = await cadreFamille(tx, qui);
  const ici = maintenant();
  const recu = await dernierRecu(tx, qui.userId, await lireConversations(tx, "famille", qui.userId));
  const base = {
    ...cadre,
    prenom: qui.nom.trim().split(/\s+/)[0] ?? "",
    enfants: enfants.map((e) => ({ id: e.id, prenom: e.prenom, annee: e.annee })),
    refus: await refusRecent(tx, qui.userId, enfants),
    message: recu && (!recu.lu || ici.getTime() - recu.le.getTime() < 7 * 86_400_000) ? { de: recu.avec, reponse: recu.reponse, detail: momentMessage(recu.le, ici) } : null,
  };
  if (!cadre.enfant) return { ...base, semaine: null };
  const { id } = cadre.enfant;
  const s = await lireSemaine(tx, id);
  const notions = await lireNotions(tx, id);
  const dure = notions.find((n) => n.cle === s.rapport?.hardSkill) ?? (notions[0] && notions[0].taux < ACQUIS ? notions[0] : undefined);
  const l = await lireLimites(tx, id);
  return {
    ...base,
    semaine: {
      minutes: [...s.jours.values()].reduce((a, b) => a + b, 0),
      prevues: l?.ecole != null && l.fin != null ? l.ecole * 5 + l.fin : null,
      defis: await lireDefis(tx, id, s.debut),
      notion: dure ? { nom: dure.nom, taux: dure.taux } : null,
      activite: s.rapport?.familyActivity ?? null,
    },
  };
}

const phraseNotion = (cle: string | null, nom: string): string => {
  const c = `notions.${cle ?? ""}`;
  return texte.has(c as "notions.calcul") ? texte(c as "notions.calcul") : `${nom}.`;
};

export async function lireBilan(tx: Tx, eleveId: string): Promise<DonneesBilan["bilan"] & { activite: string | null } | null> {
  const s = await lireSemaine(tx, eleveId);
  const notions = await lireNotions(tx, eleveId);
  const a = t.attempts;
  const parties = await tx
    .select({ id: a.id, jeu: a.gameId, bonnes: a.firstTryCorrect, total: a.itemCount })
    .from(a)
    .where(and(eq(a.studentId, eleveId), eq(a.status, "terminee"), ne(a.context, "tournoi"), gte(a.finishedAt, instantLocal(s.debut, 0)), lt(a.finishedAt, instantLocal(s.fin, 0))))
    .orderBy(desc(a.finishedAt))
    .limit(5);
  const titres = await titresJoues(tx, eleveId);
  if (!s.rapport && !s.jours.size && !parties.length) return null;
  const cote = (cle: string | null | undefined, detail: string | undefined, secours: (typeof notions)[number] | undefined) => {
    const n = notions.find((x) => x.cle === cle) ?? (s.rapport ? undefined : secours);
    if (!detail && !n) return null;
    return { texte: [n ? phraseNotion(n.cle, n.nom) : "", detail].filter(Boolean).join(" "), taux: n?.taux ?? null };
  };
  const forte = notions.at(-1);
  const faible = notions[0];
  const jours = Array.from({ length: 7 }, (_, i) => ({ jour: String(i + 1) as "1", minutes: s.jours.get(decalerJour(s.debut, i)) ?? 0 }));
  return {
    semaine: dateLongue(s.debut),
    bien: cote(s.rapport?.goodSkill, s.rapport?.goodDetail, forte && forte.taux >= ACQUIS ? forte : undefined),
    resiste: cote(s.rapport?.hardSkill, s.rapport?.hardDetail, faible && faible.taux < ACQUIS ? faible : undefined),
    activite: s.rapport?.familyActivity ?? null,
    // La fin de semaine n'apparaît que si l'enfant a joué.
    jours: jours.filter((j, i) => i < 5 || jours[5]!.minutes + jours[6]!.minutes > 0),
    jeux: parties.map((p) => ({ id: p.id, titre: titres.get(p.jeu) ?? texte("FamBilan.unJeu"), bonnes: p.bonnes, total: p.total, reussi: p.total > 0 && (p.bonnes / p.total) * 100 >= ACQUIS })),
  };
}

/** Le cadre d'une page qui parle d'un seul enfant. La ligne est déjà vérifiée. */
export async function cadreEnfant(tx: Tx, qui: QuiAdulte, id: string) {
  const { utilisateur, enfant } = await cadreFamille(tx, qui, id);
  if (!enfant) throw new Error("Enfant introuvable après le contrôle");
  return { utilisateur, enfant };
}

const proche = <T extends string>(choix: readonly T[], valeur: string | null, defaut: T): T => choix.find((c) => c === valeur) ?? defaut;
export async function lireReglages(tx: Tx, eleveId: string): Promise<Pick<DonneesTemps, "reglages" | "nouveau">> {
  const [l] = await tx.select().from(t.playLimits).where(eq(t.playLimits.studentId, eleveId));
  // Dix minutes ajoutées avant tout réglage créent la ligne : rien n'est encore choisi.
  if (!l || (l.schoolDayMinutes === null && l.weekendMinutes === null && !l.notBefore && !l.notAfter)) return { reglages: PROPOSITION, nouveau: true };
  return {
    reglages: {
      ecole: proche(DUREES_ECOLE, String(l.schoolDayMinutes), PROPOSITION.ecole),
      fin: l.weekendMinutes === null ? SANS_LIMITE : proche(DUREES_FIN, String(l.weekendMinutes), PROPOSITION.fin),
      avant: proche(HEURES_AVANT, l.notBefore?.slice(0, 5) ?? null, PROPOSITION.avant),
      apres: proche(HEURES_APRES, l.notAfter?.slice(0, 5) ?? null, PROPOSITION.apres),
    },
  };
}

/** Les conversations, et celle qui est ouverte : `avec` est son rang, à partir de 1, dans un ordre qui ne bouge pas. */
export async function lireMessagerie(tx: Tx, qui: QuiAdulte, avec?: string): Promise<DonneesMessages> {
  const { utilisateur, enfant } = await cadreFamille(tx, qui);
  const recentes = await lireConversations(tx, "famille", qui.userId);
  const stables = [...recentes].sort((a, b) => `${a.eleve}${a.classe}${a.enseignant}`.localeCompare(`${b.eleve}${b.classe}${b.enseignant}`));
  const cle = (c: (typeof recentes)[number]) => String(stables.indexOf(c) + 1);
  const c = recentes.find((x) => cle(x) === avec) ?? recentes[0];
  const ici = maintenant();
  return {
    utilisateur,
    enfant,
    conversations: recentes.map((x) => ({ cle: cle(x), nom: x.avec || texte("FamMessages.ancien"), initiales: initiales(x.avec), classe: x.nomClasse, prenom: x.prenom, nonLus: x.nonLus })),
    ouverte: c
      ? { cle: cle(c), fil: c.id, eleve: c.eleve, classe: c.classe, enseignant: c.enseignant, active: c.ouverte, messages: (await lireMessages(tx, c, qui.userId)).map((m) => ({ id: m.id, deMoi: m.deMoi, texte: m.texte, quand: momentMessage(m.le, ici) })) }
      : null,
  };
}

export async function lireCompte(tx: Tx, qui: QuiAdulte): Promise<DonneesCompte> {
  const { enfants, ...cadre } = await cadreFamille(tx, qui);
  const [u] = await tx.select({ langue: t.users.locale, avis: t.userSettings.emailPreferences }).from(t.users).leftJoin(t.userSettings, eq(t.userSettings.userId, t.users.id)).where(eq(t.users.id, qui.userId));
  const a = u?.avis ?? {};
  // Le bilan et les messages partent par défaut, les nouvelles seulement après un choix.
  return { ...cadre, courriel: qui.courriel, langue: u?.langue ?? "fr-CA", avis: { bilan: a.bilan ?? true, message: a.message ?? true, nouvelles: a.nouvelles ?? false }, enfants: enfants.map(({ id, prenom }) => ({ id, prenom })) };
}
