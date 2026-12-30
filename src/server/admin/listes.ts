import "server-only";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, min, or, sql, type SQL } from "drizzle-orm";
import type { Contenu, Rangee, Statut, Vue } from "@/ecrans/admin/Admin/vues";
import { peutFaire, peutVoir } from "@/ecrans/admin/roles";
import { ecrireDollars, PROVINCES_NOMS } from "@/ecrans/site/licence";
import { heure } from "@/i18n/dates";
import { jourCourt, jourMois } from "@/i18n/dates-admin";
import { dateLongue, joursAvant } from "@/i18n/echeance";
import { messages } from "@/messages";
import type { Adulte } from "@/server/acces/identite";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { momentLocal } from "@/server/temps-de-jeu";
import { motifRecherche, nomAction, nomRole, nomsDe, rolesTries } from "./commun";
import { chiffre, detailDe, ecrireListe as l, ecrireNombre, lireMesures, type Mesures } from "./mesures";

// Les listes de l'administration. La base ne rend que ce que le rôle peut lire ; ici, on ne prépare que ce que l'écran montre.

export const LIGNES = 50;
/** Les listes qui ont leur recherche dans toute la base. */
export const VUES_LISTES = ["users", "schools", "pay", "log"] as const satisfies readonly Vue[];
export type VueListe = (typeof VUES_LISTES)[number];
type Page = { rangees: Rangee[]; suite: boolean };
const midi = (jour: string) => new Date(`${jour}T17:00:00Z`);
const contient = (colonnes: SQL[], q: string): SQL | undefined => (q ? or(...colonnes.map((c) => sql`app.sans_accents(${c}) like app.sans_accents(${motifRecherche(q)})`)) : undefined);
const page = <T,>(lignes: T[], faire: (x: T) => Rangee): Page => ({ rangees: lignes.slice(0, LIGNES).map(faire), suite: lignes.length > LIGNES });

// ---------------------------------------------------------------- Rangées

const TON_COMPTE = { actif: "bon", invite: "attente", suspendu: "alerte", ferme: "alerte" } as const satisfies Record<string, Statut>;
async function comptes(tx: Tx, qui: Adulte, q: string): Promise<Page> {
  const u = t.users;
  const trouves = await tx.select({ id: u.id, nom: u.name, etat: u.status, espaces: u.spaces }).from(u).where(contient([sql`${u.name}`, sql`${u.email}`], q)).orderBy(desc(u.createdAt), desc(u.id)).limit(LIGNES + 1);
  const ids = trouves.map((x) => x.id);
  if (!ids.length) return { rangees: [], suite: false };
  const membres = await tx.select({ id: t.memberships.userId, role: t.memberships.role, ecole: t.schools.name }).from(t.memberships).innerJoin(t.schools, eq(t.schools.id, t.memberships.schoolId)).where(and(inArray(t.memberships.userId, ids), inArray(t.memberships.status, ["actif", "invite"]))).orderBy(t.memberships.createdAt);
  const parents = new Set((await tx.selectDistinct({ id: t.guardianships.userId }).from(t.guardianships).where(inArray(t.guardianships.userId, ids))).map((x) => x.id));
  // La base ne montre les rôles de l'équipe qu'à l'administration.
  const equipe = await tx.select({ id: t.staffRoles.userId, role: t.staffRoles.role }).from(t.staffRoles).where(and(inArray(t.staffRoles.userId, ids), isNull(t.staffRoles.revokedAt)));
  return page(trouves, (x) => {
    const [siens, roles] = [membres.filter((m) => m.id === x.id), rolesTries(equipe.filter((e) => e.id === x.id).map((e) => e.role))];
    const profils = [
      ...roles.map(nomRole),
      ...(siens.some((m) => m.role === "direction") ? [l("direction")] : []),
      ...(siens.some((m) => m.role === "enseignant") || x.espaces.includes("enseignant") ? [l("enseignant")] : []),
      ...(parents.has(x.id) || x.espaces.includes("famille") ? [l("parent")] : []),
    ];
    const reglable = peutFaire(qui.roles, "suspendre") && x.id !== qui.userId && !roles.length;
    return {
      id: x.id,
      cellules: [{ texte: x.nom || l("sansNom") }, { texte: profils.join(", ") || l("adulte") }, { texte: [...new Set(siens.map((m) => m.ecole))].join(", ") || (roles.length ? l("equipe") : "–") }, { texte: l(`etats.${x.etat}`), statut: TON_COMPTE[x.etat] }],
      action: reglable && x.etat === "actif" ? l("suspendre") : reglable && x.etat === "suspendu" ? l("retablir") : l("ouvrir"),
    };
  });
}

const RELANCE_JOURS = 60;
async function ecoles(tx: Tx, qui: Adulte, q: string): Promise<Page> {
  const e = t.schools;
  const lic = tx
    .selectDistinctOn([t.licences.schoolId], { ecole: t.licences.schoolId, fin: t.licences.endsOn, places: t.licences.seats })
    .from(t.licences)
    .where(eq(t.licences.status, "active"))
    .orderBy(t.licences.schoolId, desc(t.licences.endsOn))
    .as("lic");
  const trouvees = await tx.select({ id: e.id, nom: e.name, province: e.province, fin: lic.fin, places: lic.places }).from(e).leftJoin(lic, eq(lic.ecole, e.id)).where(contient([sql`${e.name}`], q)).orderBy(sql`${lic.fin} asc nulls last`, asc(e.name), asc(e.id)).limit(LIGNES + 1);
  const ici = maintenant();
  return page(trouvees, (x) => ({
    id: x.id,
    cellules: [{ texte: x.nom }, { texte: PROVINCES_NOMS[x.province] }, { texte: x.places === null ? "–" : ecrireNombre(x.places) }, { texte: x.fin ? dateLongue(x.fin) : l("sansLicence") }],
    action: x.fin && joursAvant(x.fin, ici) <= RELANCE_JOURS && peutFaire(qui.roles, "relancerEcole") ? l("relancer") : l("ouvrir"),
  }));
}

const TON_FACTURE = { ouverte: "attente", en_attente: "attente", payee: "bon", echec: "alerte", remboursee: undefined, annulee: undefined } as const satisfies Record<string, Statut | undefined>;
async function paiements(tx: Tx, _qui: Adulte, q: string): Promise<Page> {
  const [i, c, s] = [t.invoices, t.billingCustomers, t.subscriptions];
  const trouves = await tx
    .select({ id: i.id, etat: i.status, moyen: i.method, licence: i.licenceId, offre: s.plan, personne: t.users.name, ecole: t.schools.name })
    .from(i)
    .innerJoin(c, eq(c.id, i.customerId))
    .leftJoin(t.users, eq(t.users.id, c.userId))
    .leftJoin(t.schools, eq(t.schools.id, c.schoolId))
    .leftJoin(s, eq(s.id, i.subscriptionId))
    .where(contient([sql`coalesce(${t.users.name}, '')`, sql`coalesce(${t.schools.name}, '')`, sql`${i.number}`], q))
    .orderBy(desc(i.issuedAt), desc(i.id))
    .limit(LIGNES + 1);
  return page(trouves, (x) => ({
    id: x.id,
    cellules: [{ texte: x.personne || x.ecole || l("efface") }, { texte: x.offre ? l(`offres.${x.offre}`) : l("offres.ecole") }, { texte: x.moyen ? l(`moyens.${x.moyen}`) : l("moyens.facture") }, { texte: l(`factures.${x.etat}`), statut: TON_FACTURE[x.etat] }],
    action: x.etat === "echec" || x.etat === "en_attente" ? l("verifier") : l("ouvrir"),
  }));
}

/** Les codes d'actions dont le nom écrit contient ce texte : on cherche ce qu'on lit à l'écran. */
const simple = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const actionsNommees = (q: string): string[] => Object.entries(messages.admin.operations).filter(([, nom]) => simple(nom).includes(simple(q))).map(([code]) => code);
async function journal(tx: Tx, _qui: Adulte, q: string): Promise<Page> {
  const [a, u] = [t.auditLog, t.users];
  const codes = q ? actionsNommees(q) : [];
  const trouvees = await tx
    .select({ id: a.id, le: a.createdAt, genre: a.actorKind, acteur: a.actorId, action: a.action, motif: a.reason })
    .from(a)
    .leftJoin(u, eq(u.id, a.actorId))
    .where(q ? or(contient([sql`coalesce(${u.name}, '')`, sql`coalesce(${a.reason}, '')`], q), codes.length ? inArray(a.action, codes) : undefined) : undefined)
    .orderBy(desc(a.createdAt), desc(a.id))
    .limit(LIGNES + 1);
  const noms = await nomsDe(tx, trouvees.map((x) => x.acteur));
  return page(trouvees, (x) => ({ id: x.id, cellules: [{ texte: `${jourCourt(x.le)}, ${heure(x.le)}` }, { texte: x.genre === "systeme" ? l("systeme") : (x.acteur && noms.get(x.acteur)) || l("efface") }, { texte: nomAction(x.action) }, { texte: x.motif ?? "–" }] }));
}

const RANGEES: Record<VueListe, (tx: Tx, qui: Adulte, q: string) => Promise<Page>> = { users: comptes, schools: ecoles, pay: paiements, log: journal };
export const lireRangees = (tx: Tx, qui: Adulte, vue: VueListe, q = ""): Promise<Page> => RANGEES[vue](tx, qui, q.trim());

const ECRANS = { users: "AdminUsers", schools: "AdminEcoles", pay: "AdminPaiements", log: "AdminJournal" } as const;
export const peutLister = (qui: Adulte, vue: VueListe): boolean => peutVoir(qui.roles, ECRANS[vue]);
/** « Chercher partout » : seulement dans les listes que ce rôle peut ouvrir. Le journal a sa propre recherche. */
export async function chercherPartout(tx: Tx, qui: Adulte, q: string): Promise<Rangee[]> {
  const trouvees: Rangee[] = [];
  for (const vue of ["users", "schools", "pay"] as const) {
    if (!peutLister(qui, vue)) continue;
    trouvees.push(...(await lireRangees(tx, qui, vue, q)).rangees.slice(0, 10).map((r) => ({ ...r, vue })));
  }
  return trouvees;
}

// ---------------------------------------------------------------- À traiter

export interface ATraiter {
  relire: { nombre: number; depuis: Date | null } | null;
  scores: { nombre: number; finale: Date | null } | null;
  echecs: { nombre: number; relance: Date | null } | null;
}
/** Comptés à l'instant. `null` : ce rôle ne s'en occupe pas. */
export async function lireATraiter(tx: Tx, qui: Adulte): Promise<ATraiter> {
  const [b, e, s, x] = [t.libraryItems, t.tournamentEntries, t.subscriptions, t.tournaments];
  const relire = peutVoir(qui.roles, "AdminContenus") ? (await tx.select({ nombre: count(), depuis: min(b.submittedAt) }).from(b).where(eq(b.status, "en_attente")))[0]! : null;
  const scores = peutVoir(qui.roles, "AdminTournois")
    ? (await tx.select({ nombre: count(), finale: sql<Date | null>`min(coalesce(${x.finalAt}, ${x.endsAt}))`.mapWith(x.endsAt) }).from(e).innerJoin(t.leagues, eq(t.leagues.id, e.leagueId)).innerJoin(x, eq(x.id, t.leagues.tournamentId)).where(and(eq(e.checkStatus, "a_verifier"), isNull(x.classId))))[0]!
    : null;
  const echecs = peutVoir(qui.roles, "AdminPaiements") ? (await tx.select({ nombre: count(), relance: sql<Date | null>`min(${s.nextRetryAt}) filter (where ${s.nextRetryAt} >= ${maintenant()})`.mapWith(s.nextRetryAt) }).from(s).where(eq(s.status, "echec")))[0]! : null;
  return { relire, scores, echecs };
}
export const pastilles = (a: ATraiter): Partial<Record<Vue, number>> => ({ ...(a.relire ? { review: a.relire.nombre } : {}), ...(a.scores ? { chal: a.scores.nombre } : {}), ...(a.echecs ? { pay: a.echecs.nombre } : {}) });

// ---------------------------------------------------------------- Chiffres du haut

async function chiffres(tx: Tx, vue: VueListe, m: Mesures, a: ATraiter): Promise<Contenu["chiffres"]> {
  switch (vue) {
    case "users":
      return [chiffre(m, "eleves", detailDe(m, "eleves_accord_pourcent", "accords")), chiffre(m, "enseignants", detailDe(m, "enseignants_actifs_7j", "actifsSemaine")), chiffre(m, "parents", detailDe(m, "familles_abonnees", "abonnes"))];
    case "schools":
      return [chiffre(m, "ecoles_abonnees", l("auQuebec", { n: ecrireNombre(m.lire("ecoles_abonnees", "QC") ?? 0) })), chiffre(m, "classes_ouvertes", detailDe(m, "eleves_par_classe", "parClasse")), chiffre(m, "licences_a_renouveler", l("trenteJours"))];
    case "pay":
      return [
        chiffre(m, "familles_abonnees", detailDe(m, "revenu_familles_cents", "parMois", ecrireDollars)),
        chiffre(m, "ecoles_abonnees", detailDe(m, "revenu_ecoles_cents", "parMois", ecrireDollars)),
        { valeur: ecrireNombre(a.echecs?.nombre ?? 0), detail: a.echecs?.relance ? l("relance", { date: jourMois(a.echecs.relance, maintenant()) }) : l("sansRelance") },
      ];
    case "log": {
      const [membres] = await tx.select({ n: sql<number>`count(distinct ${t.users.id})::int`, sans: sql<number>`(count(distinct ${t.users.id}) filter (where not coalesce(${t.users.twoFactorEnabled}, false)))::int` }).from(t.staffRoles).innerJoin(t.users, eq(t.users.id, t.staffRoles.userId)).where(isNull(t.staffRoles.revokedAt));
      const r = t.dataRequests;
      const [demandes] = await tx.select({ n: count(), avant: min(r.dueAt) }).from(r).where(inArray(r.status, ["recue", "en_cours"]));
      return [
        chiffre(m, "incidents_ouverts_90j", l("depuis90")),
        { valeur: ecrireNombre(membres?.n ?? 0), detail: membres?.sans ? l("sansDouble", { n: membres.sans }) : l("tousDouble") },
        { valeur: ecrireNombre(demandes?.n ?? 0), detail: demandes?.avant ? l("repondreAvant", { date: jourMois(demandes.avant, maintenant()) }) : l("sous30") },
      ];
    }
  }
}

export async function lireListe(tx: Tx, qui: Adulte, vue: VueListe) {
  const a = await lireATraiter(tx, qui);
  const { rangees, suite } = await lireRangees(tx, qui, vue);
  return { vue, contenu: { chiffres: await chiffres(tx, vue, await lireMesures(tx), a), rangees }, suite, pastilles: pastilles(a) };
}

/** Licences en service qui finissent dans les trente jours, sans la suivante déjà active. */
export async function renouvellements(tx: Tx) {
  const x = t.licences;
  const aujourdhui = momentLocal(maintenant()).jour;
  const [r] = await tx
    .select({ nombre: count(), debut: min(x.endsOn), fin: sql<string | null>`max(${x.endsOn})::text` })
    .from(x)
    .where(and(eq(x.status, "active"), isNotNull(x.endsOn), sql`${x.endsOn} between ${aujourdhui}::date and ${aujourdhui}::date + 30`, sql`not exists (select 1 from licences s where s.school_id = ${x.schoolId} and s.status = 'active' and s.starts_on > ${x.endsOn})`));
  return { nombre: r?.nombre ?? 0, debut: r?.debut ? midi(r.debut) : null, fin: r?.fin ? midi(r.fin) : null };
}
