import "server-only";
import { and, asc, desc, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import type { DonneesAccueilEcole } from "@/ecrans/ecole/EcoAccueil/EcoAccueil";
import type { DonneesClasses } from "@/ecrans/ecole/EcoClasses/EcoClasses";
import type { DonneesCompteEcole } from "@/ecrans/ecole/EcoCompte/EcoCompte";
import type { DonneesVie } from "@/ecrans/ecole/EcoDonnees/EcoDonnees";
import type { DonneesEnseignants } from "@/ecrans/ecole/EcoEnseignants/EcoEnseignants";
import type { DonneesRapport } from "@/ecrans/ecole/EcoRapport/EcoRapport";
import { dateLongue, joursAvant } from "@/i18n/echeance";
import { jour } from "@/i18n/dates";
import { initiales } from "@/i18n/initiales";
import { messages } from "@/messages";
import { route } from "@/routes";
import type { QuiAdulte } from "@/server/acces/cadre";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { decalerJour, lundiDe, momentLocal } from "@/server/temps-de-jeu";
import { compterRelances } from "./accords";

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "ecole" });

export type Ecole = typeof t.schools.$inferSelect;
/** L'école que dirige la personne connectée. `definirPage` a déjà vérifié la direction : l'absence est une panne, pas un cas normal. */
export async function ecoleCourante(tx: Tx, qui: { userId: string }): Promise<Ecole> {
  const [l] = await tx
    .select({ ecole: t.schools })
    .from(t.memberships)
    .innerJoin(t.schools, eq(t.schools.id, t.memberships.schoolId))
    .where(and(eq(t.memberships.userId, qui.userId), eq(t.memberships.role, "direction"), eq(t.memberships.status, "actif")))
    .orderBy(asc(t.memberships.createdAt), asc(t.memberships.id))
    .limit(1);
  if (!l) throw new Error("Aucune école pour cette personne");
  return l.ecole;
}
export const cadreEcole = (qui: QuiAdulte) => ({ utilisateur: { nom: qui.nom, initiales: initiales(qui.nom), detail: texte("direction") } });

// Contrôles de ligne : un membre, une invitation ou un import de mon école.
export const estMembreIci = async (tx: Tx, id: string, qui: { userId: string }) => {
  const { id: ecole } = await ecoleCourante(tx, qui);
  const m = t.memberships;
  return (await tx.select({ id: m.id }).from(m).where(and(eq(m.id, id), eq(m.schoolId, ecole), ne(m.userId, qui.userId)))).length > 0;
};
export const estInvitationIci = async (tx: Tx, id: string, qui: { userId: string }) => {
  const { id: ecole } = await ecoleCourante(tx, qui);
  return (await tx.select({ id: t.invitations.id }).from(t.invitations).where(and(eq(t.invitations.id, id), eq(t.invitations.schoolId, ecole)))).length > 0;
};
export const estImportIci = async (tx: Tx, id: string, qui: { userId: string }) => {
  const { id: ecole } = await ecoleCourante(tx, qui);
  return (await tx.select({ id: t.imports.id }).from(t.imports).where(and(eq(t.imports.id, id), eq(t.imports.schoolId, ecole)))).length > 0;
};

// ---------------------------------------------------------------- Chiffres

export interface Synthese {
  classes: number;
  eleves: number;
  recus: number;
  attente: number;
  refus: number;
  enseignants: number;
  actifs: number;
  invites: number;
  /** Par semaine, parmi les élèves dont le parent accepte le partage. `null` : ils sont moins de dix, ou personne n'a joué. */
  minutes: number | null;
}
export async function lireSynthese(tx: Tx, ecole: string): Promise<Synthese> {
  const ici = maintenant();
  const semaine = decalerJour(lundiDe(ici), -7);
  const r = await tx.execute<Record<"classes" | "eleves" | "accords_recus" | "accords_attente" | "accords_refus" | "enseignants" | "enseignants_actifs" | "invitations_ouvertes", string> & { minutes_par_eleve: number | null }>(sql`select * from app.ecole_synthese(${ecole}::uuid, ${semaine}::date, ${ici.toISOString()}::timestamptz)`);
  const l = r.rows[0];
  if (!l) throw new Error("École illisible");
  return { classes: Number(l.classes), eleves: Number(l.eleves), recus: Number(l.accords_recus), attente: Number(l.accords_attente), refus: Number(l.accords_refus), enseignants: Number(l.enseignants), actifs: Number(l.enseignants_actifs), invites: Number(l.invitations_ouvertes), minutes: l.minutes_par_eleve };
}
export async function licenceActuelle(tx: Tx, ecole: string) {
  const l = t.licences;
  const [actuelle] = await tx.select({ id: l.id, debut: l.startsOn, fin: l.endsOn, places: l.seats }).from(l).where(and(eq(l.schoolId, ecole), eq(l.status, "active"))).orderBy(desc(l.endsOn)).limit(1);
  return actuelle ?? null;
}
/** Une licence se renouvelle à partir de 60 jours avant sa fin. */
export const BIENTOT = 60;

/**
 * Moyennes par niveau et par notion, sans les élèves dont le parent refuse le partage. La base regroupe les niveaux de moins de 10 élèves et retire ce qui reste trop petit.
 * Le nombre d'élèves de chaque moyenne ne sort jamais d'ici : avec lui, on pourrait retrouver un petit groupe en soustrayant deux chiffres.
 */
export async function lireRapport(tx: Tx, ecole: string): Promise<DonneesRapport["niveaux"]> {
  const r = await tx.execute<{ annee: number | null; nom: string; taux: number }>(sql`select r.annee, s.name as nom, r.pourcentage as taux from app.ecole_rapport(${ecole}::uuid) r join skills s on s.slug = r.notion order by r.annee nulls last, r.pourcentage desc, s.position`);
  const niveaux = new Map<string, DonneesRapport["niveaux"][number]>();
  for (const l of r.rows) {
    const cle = l.annee === null ? "autres" : String(l.annee);
    const n = niveaux.get(cle) ?? { cle, nom: l.annee === null ? texte("EcoRapport.autres") : texte("EcoRapport.annee", { annee: l.annee }), notions: [] };
    n.notions.push({ nom: l.nom, taux: l.taux });
    niveaux.set(cle, n);
  }
  return [...niveaux.values()];
}
export function saison(d: Date): string {
  const { jour: j } = momentLocal(d);
  const mois = Number(j.slice(5, 7));
  return texte("EcoRapport.saison", { saison: mois >= 8 ? "automne" : mois <= 3 ? "hiver" : "printemps", annee: j.slice(0, 4) });
}

const VOISINS = 3;
/** Les trois notions les plus fragiles. Deux niveaux presque égaux partagent une ligne : « Fractions, 4e et 5e ». */
function notionsFragiles(niveaux: DonneesRapport["niveaux"]): DonneesAccueilEcole["notions"] {
  const par = new Map<string, { cle: string; taux: number }[]>();
  for (const n of niveaux) if (n.cle !== "autres") for (const x of n.notions) par.set(x.nom, [...(par.get(x.nom) ?? []), { cle: n.cle, taux: x.taux }]);
  return [...par]
    .map(([nom, l]) => {
      const bas = Math.min(...l.map((x) => x.taux));
      const garde = l.filter((x) => x.taux <= bas + VOISINS);
      const rangs = garde.map((x) => texte("EcoAccueil.rang", { annee: Number(x.cle) }));
      return { nom: `${nom}, ${new Intl.ListFormat("fr-CA").format(rangs)}`, taux: Math.round(garde.reduce((s, x) => s + x.taux, 0) / garde.length) };
    })
    .sort((a, b) => a.taux - b.taux)
    .slice(0, 3);
}

export async function lireAccueilEcole(tx: Tx, qui: QuiAdulte): Promise<DonneesAccueilEcole> {
  const ecole = await ecoleCourante(tx, qui);
  const s = await lireSynthese(tx, ecole.id);
  const l = await licenceActuelle(tx, ecole.id);
  const jours = l ? joursAvant(l.fin, maintenant()) : null;
  return {
    ...cadreEcole(qui),
    ecole: ecole.name,
    eleves: s.eleves,
    licence: l && jours !== null ? { fin: dateLongue(l.fin), jours, alerte: jours <= BIENTOT } : null,
    enseignants: { actifs: s.actifs, total: s.enseignants },
    accords: s.recus,
    minutes: s.minutes,
    notions: notionsFragiles(await lireRapport(tx, ecole.id)),
    invites: s.invites,
    manquent: s.eleves - s.recus,
  };
}

// ---------------------------------------------------------------- Équipe

const femme = (affiche: string | null) => (affiche?.startsWith("Mme") ? "f" : affiche?.startsWith("M.") ? "m" : "x");
function visite(d: Date | null, ici: Date): string {
  if (!d) return texte("EcoEnseignants.jamais");
  const j = jour(d, ici);
  return j.charAt(0).toUpperCase() + j.slice(1);
}

/** L'équipe de l'école : enseignants, puis invitations sans réponse, puis les autres membres de la direction. */
export async function lireEquipe(tx: Tx, qui: QuiAdulte): Promise<DonneesEnseignants> {
  const ecole = await ecoleCourante(tx, qui);
  const [m, u, i] = [t.memberships, t.users, t.invitations];
  const ici = maintenant();
  const membres = await tx.select({ id: m.id, userId: m.userId, role: m.role, statut: m.status, nom: u.name, affiche: u.displayName, vu: u.lastSeenAt, courriel: u.email }).from(m).innerJoin(u, eq(u.id, m.userId)).where(and(eq(m.schoolId, ecole.id), ne(m.status, "retire"), ne(m.userId, qui.userId))).orderBy(sql`${m.role} = 'direction'`, sql`${m.status} = 'invite'`, asc(u.name));
  const classes = await tx.select({ userId: t.classTeachers.userId, nom: t.classes.name }).from(t.classTeachers).innerJoin(t.classes, eq(t.classes.id, t.classTeachers.classId)).where(and(eq(t.classes.schoolId, ecole.id), isNull(t.classes.archivedAt), eq(t.classes.kind, "classe"))).orderBy(asc(t.classes.name));
  const invitations = await tx.select({ id: i.id, courriel: i.email, role: i.kind }).from(i).where(and(eq(i.schoolId, ecole.id), eq(i.status, "envoyee"), inArray(i.kind, ["enseignant", "direction"]))).orderBy(asc(i.email));
  const connus = new Set(membres.map((x) => x.courriel));
  const s = await lireSynthese(tx, ecole.id);
  return {
    ...cadreEcole(qui),
    places: s.enseignants,
    lignes: [
      ...membres.map((x) => ({
        id: x.id,
        nom: x.nom,
        classes: classes.filter((c) => c.userId === x.userId).map((c) => c.nom).join(", ") || (x.role === "direction" ? texte("EcoEnseignants.direction") : ""),
        visite: visite(x.vu, ici),
        statut: x.statut === "invite" ? ("invite" as const) : ("actif" as const),
        genre: femme(x.affiche) as "f" | "m" | "x",
        invitation: x.statut === "invite" ? (invitations.find((y) => y.courriel === x.courriel)?.id ?? null) : null,
      })),
      ...invitations.filter((x) => !connus.has(x.courriel)).map((x) => ({ id: x.id, nom: x.courriel, classes: x.role === "direction" ? texte("EcoEnseignants.direction") : "", visite: texte("EcoEnseignants.jamais"), statut: "invite" as const, genre: "x" as const, invitation: x.id })),
    ],
  };
}

/** Un membre à changer : son rôle, ses classes, et toutes celles de l'école. */
export async function lireMembre(tx: Tx, qui: QuiAdulte, id: string) {
  const ecole = await ecoleCourante(tx, qui);
  const [m, u] = [t.memberships, t.users];
  const [x] = await tx.select({ id: m.id, userId: m.userId, role: m.role, nom: u.name, statut: m.status }).from(m).innerJoin(u, eq(u.id, m.userId)).where(and(eq(m.id, id), eq(m.schoolId, ecole.id), ne(m.userId, qui.userId)));
  if (!x || x.statut === "retire") return null;
  const siennes = new Set((await tx.select({ id: t.classTeachers.classId }).from(t.classTeachers).where(eq(t.classTeachers.userId, x.userId))).map((c) => c.id));
  const classes = await classesDe(tx, ecole.id);
  return { id: x.id, nom: x.nom, role: x.role, classes: classes.map((c) => ({ id: c.id, nom: c.nom, sienne: siennes.has(c.id) })) };
}

// ---------------------------------------------------------------- Classes

export const classesDe = (tx: Tx, ecole: string) => tx.select({ id: t.classes.id, nom: t.classes.name, annee: t.classes.grade }).from(t.classes).where(and(eq(t.classes.schoolId, ecole), isNull(t.classes.archivedAt), eq(t.classes.kind, "classe"))).orderBy(asc(t.classes.grade), asc(t.classes.name));

export interface ClasseComptee extends Record<string, unknown> {
  id: string;
  nom: string;
  enseignants: string[];
  eleves: string;
  accords: string;
}
export const compterClasses = async (tx: Tx, ecole: string) => (await tx.execute<ClasseComptee>(sql`select id, nom, enseignants, eleves, accords from app.ecole_classes(${ecole}::uuid)`)).rows.map((c) => ({ ...c, eleves: Number(c.eleves), accords: Number(c.accords) }));

export async function lireClasses(tx: Tx, qui: QuiAdulte): Promise<DonneesClasses> {
  const ecole = await ecoleCourante(tx, qui);
  const l = await compterClasses(tx, ecole.id);
  const [enCours] = await tx.select({ id: t.imports.id, nom: t.imports.fileName }).from(t.imports).where(and(eq(t.imports.schoolId, ecole.id), eq(t.imports.status, "a_verifier"), gt(t.imports.eraseAt, sql`now()`))).orderBy(desc(t.imports.createdAt)).limit(1);
  return { ...cadreEcole(qui), nombre: l.length, classes: l.map((c) => ({ id: c.id, nom: c.nom, enseignant: c.enseignants.join(", "), eleves: c.eleves, accords: c.accords })), enCours: enCours ?? null };
}

// ---------------------------------------------------------------- Rapport, vie privée, compte

export async function lireRapportEcole(tx: Tx, qui: QuiAdulte): Promise<DonneesRapport> {
  const ecole = await ecoleCourante(tx, qui);
  return { ...cadreEcole(qui), saison: saison(maintenant()), niveaux: await lireRapport(tx, ecole.id), pdf: `${route("EcoRapport")}/pdf` };
}
export async function lireVie(tx: Tx, qui: QuiAdulte): Promise<DonneesVie> {
  const ecole = await ecoleCourante(tx, qui);
  const s = await lireSynthese(tx, ecole.id);
  const base = route("EcoDonnees");
  return { ...cadreEcole(qui), recus: s.recus, attente: s.attente, sansDemande: s.eleves - s.recus - s.attente - s.refus, refus: s.refus, relances: await compterRelances(ecole.id), liens: { evaluation: `${base}/evaluation`, contrat: `${base}/contrat`, registre: `${base}/registre` } };
}
export async function lireCompte(tx: Tx, qui: QuiAdulte): Promise<DonneesCompteEcole> {
  const e = await ecoleCourante(tx, qui);
  return { ...cadreEcole(qui), ecole: { nom: e.name, adresse: e.billingAddress ?? "", courriel: e.billingEmail ?? "", annee: e.schoolYear }, code: e.joinCode, connexion: qui.courriel };
}
