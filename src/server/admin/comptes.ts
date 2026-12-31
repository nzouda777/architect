import "server-only";
import { and, count, desc, eq, inArray, isNull, or } from "drizzle-orm";
import type { AbonnementFiche } from "@/ecrans/admin/AdmFiche/Abonnement";
import type { DonneesFiche, Dossier } from "@/ecrans/admin/AdmFiche/AdmFiche";
import { peutFaire } from "@/ecrans/admin/roles";
import { jourCourt, jourMois, jourTitre } from "@/i18n/dates-admin";
import { ajouterJours, jourIso } from "@/i18n/dates-prof";
import { dateLongue } from "@/i18n/echeance";
import type { Adulte } from "@/server/acces/identite";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { droits } from "@/server/paiement/droits";
import { dernierJour } from "@/server/paiement/lectures";
import { JOURS_MAX, offresUtiles, peutRecevoir } from "@/server/paiement/offerts";
import { nomAction, nomRole, rolesTries, texte } from "./commun";

// La fiche d'un adulte. Aucun prénom d'élève ici : seulement leur nombre. Le dossier d'un élève s'ouvre à part, avec un motif.

const ACTIONS = 5;

export async function lireFiche(tx: Tx, qui: Adulte, id: string): Promise<DonneesFiche> {
  const ici = maintenant();
  const [u] = await tx.select({ nom: t.users.name, courriel: t.users.email, etat: t.users.status, cree: t.users.createdAt, vu: t.users.lastSeenAt, espaces: t.users.spaces }).from(t.users).where(eq(t.users.id, id));
  if (!u) throw new Error("Compte illisible");
  // La base ne montre les rôles de l'équipe qu'à l'administration.
  const equipe = rolesTries((await tx.select({ role: t.staffRoles.role }).from(t.staffRoles).where(and(eq(t.staffRoles.userId, id), isNull(t.staffRoles.revokedAt)))).map((x) => x.role));
  const ecoles = await tx.select({ role: t.memberships.role, ecole: t.schools.name }).from(t.memberships).innerJoin(t.schools, eq(t.schools.id, t.memberships.schoolId)).where(and(eq(t.memberships.userId, id), inArray(t.memberships.status, ["actif", "invite"]))).orderBy(t.memberships.createdAt);
  const enfants = await tx.select({ id: t.guardianships.studentId }).from(t.guardianships).where(eq(t.guardianships.userId, id)).orderBy(t.guardianships.createdAt, t.guardianships.id);
  const abonnements = await tx
    .select({ offre: t.subscriptions.plan, etat: t.subscriptions.status, essai: t.subscriptions.nextRetryAt })
    .from(t.subscriptions)
    .innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.subscriptions.customerId))
    .where(and(eq(t.billingCustomers.userId, id), inArray(t.subscriptions.status, ["actif", "echec"])));
  const factures = await tx
    .select({ id: t.invoices.id, etat: t.invoices.status, le: t.invoices.issuedAt })
    .from(t.invoices)
    .innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.invoices.customerId))
    .where(eq(t.billingCustomers.userId, id))
    .orderBy(desc(t.invoices.issuedAt))
    .limit(5);
  const a = t.auditLog;
  const traces = await tx.select({ id: a.id, action: a.action, motif: a.reason, le: a.createdAt }).from(a).where(or(eq(a.actorId, id), and(eq(a.targetKind, "compte"), eq(a.targetId, id)))).orderBy(desc(a.createdAt), desc(a.id)).limit(ACTIONS);

  const f = (cle: string, v?: Record<string, string | number>) => texte(`AdmFiche.${cle}` as never, v as never) as string;
  const profils = [
    ...equipe.map(nomRole),
    ...(ecoles.some((x) => x.role === "direction") ? [f("direction")] : []),
    ...(ecoles.some((x) => x.role === "enseignant") || u.espaces.includes("enseignant") ? [f("enseignant")] : []),
    ...(enfants.length || u.espaces.includes("famille") ? [f("parent")] : []),
  ];
  const echec = abonnements.find((x) => x.etat === "echec");
  const refusee = factures.find((x) => x.etat === "echec");
  return {
    id,
    nom: u.nom || f("sansNom"),
    profil: [profils.join(", ") || f("adulte"), ...abonnements.map((x) => f(`offres.${x.offre}`))].join(", "),
    etat: u.etat,
    alerte: echec ? [refusee ? f("refuse", { date: jourMois(refusee.le, ici) }) : f("refuseSansDate"), echec.essai ? f("essai", { date: jourMois(echec.essai, ici) }) : ""].filter(Boolean).join(" ") : null,
    compte: [
      { nom: f("courriel"), valeur: u.courriel },
      ...(ecoles.length ? [{ nom: f("ecole"), valeur: [...new Set(ecoles.map((x) => x.ecole))].join(", ") }] : []),
      ...(enfants.length ? [{ nom: f("enfants"), valeur: String(enfants.length) }] : []),
      { nom: f("cree"), valeur: dateLongue(u.cree) },
      { nom: f("visite"), valeur: u.vu ? jourTitre(u.vu, ici) : f("jamais") },
    ],
    actions: traces.map((x) => ({ id: x.id, titre: nomAction(x.action), detail: x.motif, date: jourCourt(x.le) })),
    paiement: factures[0]?.id ?? null,
    abonnement: await lireAbonnementFiche(tx, qui, id),
    enfants: peutFaire(qui.roles, "ouvrirDossier") ? enfants.map((x) => x.id) : [],
    peut: { lien: peutFaire(qui.roles, "envoyerLien") && (u.etat === "actif" || u.etat === "invite"),
      suspendre: peutFaire(qui.roles, "suspendre") && id !== qui.userId && !equipe.length && (u.etat === "actif" || u.etat === "suspendu") },
  };
}

/** Les droits se lisent à l'heure vraie, comme partout où ils ouvrent quelque chose. */
async function lireAbonnementFiche(tx: Tx, qui: Adulte, id: string): Promise<AbonnementFiche | null> {
  const ici = new Date();
  const offres = await offresUtiles(tx, id);
  const d = await droits(tx, { userId: id }, ici);
  const abos = { pro: d.pro, famille: d.abonnementFamille };
  // Un cadeau donné reste visible, et peut être retiré, même si le compte a changé d'espace depuis.
  const vues = (["pro", "famille"] as const).filter((o) => offres.includes(o) || abos[o] || d.offerts[o]);
  if (!vues.length) return null;
  const peut = peutFaire(qui.roles, "offrirAbonnement");
  const libres = peut && (await peutRecevoir(tx, qui.userId, id)) === "oui" ? offres.filter((o) => !d.offerts[o]) : [];
  const jour = jourIso(ici);
  return {
    lignes: vues.map((offre) => {
      const [a, cadeau] = [abos[offre], d.offerts[offre]];
      if (a?.echec) return { offre, etat: "echec", date: dateLongue(a.echec.jusquAu) };
      if (a?.arret) return { offre, etat: "fin", date: dernierJour(a.arret) };
      if (a) return { offre, etat: "paye", date: a.fin ? dateLongue(a.fin) : "" };
      if (offre === "pro" && d.enseignant === "ecole") return { offre, etat: "ecole", date: "" };
      return cadeau ? { offre, etat: "offert", date: dateLongue(cadeau.fin) } : { offre, etat: "gratuit", date: "" };
    }),
    retirer: peut ? vues.flatMap((offre) => (d.offerts[offre] ? [{ id: d.offerts[offre].id, offre }] : [])) : [],
    offrir: libres.length ? { offres: libres, payees: libres.filter((o) => abos[o]), premier: jour, dernier: ajouterJours(jour, JOURS_MAX) } : null,
  };
}

/** L'enfant est bien rattaché à ce compte : on n'ouvre pas un dossier avec un identifiant trouvé ailleurs. */
export const estEnfantDe = async (tx: Tx, enfant: string, compte: string): Promise<boolean> =>
  (await tx.select({ id: t.guardianships.id }).from(t.guardianships).where(and(eq(t.guardianships.studentId, enfant), eq(t.guardianships.userId, compte)))).length > 0;
export const aUnParent = async (tx: Tx, enfant: string): Promise<boolean> => (await tx.select({ id: t.guardianships.id }).from(t.guardianships).where(eq(t.guardianships.studentId, enfant)).limit(1)).length > 0;

/** À lire dans `avecDossier` seulement. Ce qui sert à aider un parent : ni note d'enseignant, ni réponse, ni résultat. */
export async function lireDossier(tx: Tx, eleve: string): Promise<Dossier | null> {
  const [s] = await tx.select({ prenom: t.students.firstName, initiale: t.students.lastInitial, annee: t.students.grade, cree: t.students.createdAt, actif: t.students.lastActiveAt, efface: t.students.eraseBy }).from(t.students).where(eq(t.students.id, eleve));
  if (!s) return null;
  const classes = await tx.select({ nom: t.classes.name }).from(t.enrollments).innerJoin(t.classes, eq(t.classes.id, t.enrollments.classId)).where(and(eq(t.enrollments.studentId, eleve), isNull(t.enrollments.leftAt)));
  const reponses = await tx.select({ portee: t.consents.scope, oui: t.consents.granted }).from(t.consents).where(eq(t.consents.studentId, eleve)).orderBy(desc(t.consents.signedAt), desc(t.consents.id));
  const [parties] = await tx.select({ n: count() }).from(t.attempts).where(eq(t.attempts.studentId, eleve));
  const accord = (p: (typeof t.PORTEES_ACCORD)[number]) => reponses.find((x) => x.portee === p)?.oui ?? null;
  return {
    eleve: `${s.prenom} ${s.initiale}`.trim(),
    annee: s.annee,
    classes: classes.map((x) => x.nom),
    cree: dateLongue(s.cree),
    actif: s.actif ? dateLongue(s.actif) : null,
    efface: s.efface ? dateLongue(s.efface) : null,
    parties: parties?.n ?? 0,
    accords: { compte: accord("compte"), tournois: accord("tournois"), partage: accord("partage") },
  };
}
