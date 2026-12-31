import "server-only";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { DonneesEcole } from "@/ecrans/admin/AdmEcole/AdmEcole";
import { peutFaire } from "@/ecrans/admin/roles";
import { calculerLicence, ecrireCents, PROVINCES_NOMS } from "@/ecrans/site/licence";
import { jourCourt, jourMois } from "@/i18n/dates-admin";
import { ajouterJours, jourIso } from "@/i18n/dates-prof";
import { dateLongue, joursAvant } from "@/i18n/echeance";
import type { Adulte } from "@/server/acces/identite";
import { t, uuidV7, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { JOURS_MAX, lireFin, type Duree } from "@/server/paiement/offerts";
import { decalerJour, momentLocal } from "@/server/temps-de-jeu";
import { nomsDe, texte } from "./commun";

const f = (cle: string, v?: Record<string, string | number>) => texte(`AdmEcole.${cle}` as never, v as never) as string;
/** Un jour du calendrier, vers midi : la même date dans tous les fuseaux du Canada. */
const midi = (jour: string) => new Date(`${jour}T17:00:00Z`);
const ecrireDate = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-CA", { timeZone: "America/Toronto", ...o }).format(d);
const BIENTOT = 60;
const ACTIF_JOURS = 30;
const PROLONGATION_JOURS = 30;

/** La licence en service qui finit le plus tard. */
export async function licenceDe(tx: Tx, ecole: string, verrou = false) {
  const l = t.licences;
  const q = tx.select({ id: l.id, fin: l.endsOn, places: l.seats }).from(l).where(and(eq(l.schoolId, ecole), eq(l.status, "active"))).orderBy(desc(l.endsOn)).limit(1);
  const [x] = verrou ? await q.for("update") : await q;
  return x ?? null;
}
const facturesDe = (tx: Tx, ecole: string) =>
  tx
    .select({ id: t.invoices.id, numero: t.invoices.number, etat: t.invoices.status, emise: t.invoices.issuedAt, avant: t.invoices.dueAt, payee: t.invoices.paidAt, total: t.invoices.totalCents })
    .from(t.invoices)
    .innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.invoices.customerId))
    .where(and(eq(t.billingCustomers.schoolId, ecole), ne(t.invoices.status, "annulee")))
    .orderBy(desc(t.invoices.issuedAt))
    .limit(5);
export const factureAPayer = async (tx: Tx, ecole: string) => (await facturesDe(tx, ecole)).find((x) => x.etat === "ouverte" || x.etat === "echec") ?? null;

export async function lireEcole(tx: Tx, qui: Adulte, id: string): Promise<DonneesEcole> {
  const ici = maintenant();
  const [e] = await tx.select().from(t.schools).where(eq(t.schools.id, id));
  if (!e) throw new Error("École illisible");
  const [m, u] = [t.memberships, t.users];
  const depuis = new Date(ici.getTime() - ACTIF_JOURS * 86_400_000).toISOString();
  const [profs] = await tx
    .select({ total: sql<number>`count(*)::int`, actifs: sql<number>`count(*) filter (where ${u.lastSeenAt} >= ${depuis}::timestamptz)::int` })
    .from(m)
    .innerJoin(u, eq(u.id, m.userId))
    .where(and(eq(m.schoolId, id), eq(m.role, "enseignant"), inArray(m.status, ["actif", "invite"])));
  const licence = await licenceDe(tx, id);
  const jours = licence ? joursAvant(licence.fin, ici) : 0;
  const factures = await facturesDe(tx, id);
  const aPayer = factures.find((x) => x.etat === "ouverte" || x.etat === "echec");
  const soumissions = await tx.select({ id: t.quotes.id, le: t.quotes.createdAt }).from(t.quotes).where(eq(t.quotes.schoolId, id)).orderBy(desc(t.quotes.createdAt)).limit(2);
  const notes = await tx.select().from(t.schoolFollowups).where(eq(t.schoolFollowups.schoolId, id)).orderBy(desc(t.schoolFollowups.happenedOn), desc(t.schoolFollowups.createdAt)).limit(10);
  const noms = await nomsDe(tx, notes.map((x) => x.createdBy));
  const etats = { payee: "fait", remboursee: "rembourse", echec: "refuse", ouverte: "attente", en_attente: "attente", annulee: "attente" } as const;
  const suivi = [
    ...soumissions.map((x) => ({ id: x.id, le: x.le, titre: f("soumission"), detail: jourMois(x.le, ici), etat: "fait" as const })),
    ...factures.slice(0, 3).map((x) => ({
      id: x.id,
      le: x.emise,
      titre: f("facture", { numero: x.numero }),
      detail: x.etat === "payee" && x.payee ? f("payee", { date: jourMois(x.payee, ici) }) : x.avant ? f("payerAvant", { date: ecrireDate(x.avant, { day: "numeric", month: "long" }) }) : jourMois(x.emise, ici),
      etat: etats[x.etat],
    })),
    ...notes.map((x) => {
      const le = midi(x.happenedOn);
      const detail = x.kind === "evaluation_vie_privee" ? f("signee", { date: ecrireDate(le, { month: "long", year: "numeric" }) }) : [jourMois(le, ici), (x.createdBy && noms.get(x.createdBy)) || "", x.body].filter(Boolean).join(", ");
      return { id: x.id, le, titre: f(`genres.${x.kind}`), detail, etat: "fait" as const };
    }),
  ].sort((a, b) => b.le.getTime() - a.le.getTime());
  const province = PROVINCES_NOMS[e.province];
  return {
    id,
    nom: e.name,
    resume: licence ? f("resume", { province, places: licence.places }) : f("sansLicence", { province }),
    enseignants: f("actifsSur", { actifs: profs?.actifs ?? 0, total: profs?.total ?? 0 }),
    fin: licence ? { texte: jourCourt(midi(licence.fin)), attention: jours <= BIENTOT, finie: jours < 0 } : null,
    // Le montant de la facture en cours, sinon celui d'un renouvellement au même nombre d'élèves.
    renouvellement: aPayer ? ecrireCents(aPayer.total) : licence ? ecrireCents(calculerLicence(licence.places, e.province).total) : null,
    suivi: suivi.map((x) => ({ id: x.id, titre: x.titre, detail: x.detail, etat: x.etat })),
    peut: { facturer: Boolean(aPayer) && peutFaire(qui.roles, "envoyerFacture"), prolonger: licence !== null && peutFaire(qui.roles, "prolonger"), offrir: (licence === null || licence.fin < jourIso(new Date())) && peutFaire(qui.roles, "prolonger") ? { premier: ajouterJours(jourIso(new Date()), 1), dernier: ajouterJours(jourIso(new Date()), JOURS_MAX), eleves: licence?.places ?? 100 } : null, noter: peutFaire(qui.roles, "noterAppel") },
  };
}

export const noter = (tx: Tx, qui: string, ecole: string, genre: "appel" | "prolongation" | "note", body: string) =>
  tx.insert(t.schoolFollowups).values({ id: uuidV7(), schoolId: ecole, kind: genre, body, happenedOn: momentLocal(maintenant()).jour, createdBy: qui });

/** Trente jours de plus sur la licence en service. La facture du renouvellement ne change pas. */
export async function prolonger(tx: Tx, qui: string, ecole: string, motif: string): Promise<{ etat: "prolongee"; avant: string; apres: string } | { etat: "sans_licence" }> {
  const l = await licenceDe(tx, ecole, true);
  if (!l) return { etat: "sans_licence" };
  // Une licence déjà finie repart d'aujourd'hui : trente jours utiles, pas trente jours passés.
  const aujourdhui = momentLocal(maintenant()).jour;
  const fin = decalerJour(l.fin > aujourdhui ? l.fin : aujourdhui, PROLONGATION_JOURS);
  await tx.update(t.licences).set({ endsOn: fin, updatedAt: new Date() }).where(eq(t.licences.id, l.id));
  await noter(tx, qui, ecole, "prolongation", `${f("jusquau", { date: dateLongue(fin) })} ${motif}`);
  return { etat: "prolongee", avant: l.fin, apres: fin };
}

/** Une licence sans prix ni facture, pour une école qui n'en a pas en cours. Une licence en cours se prolonge. Les jours sont ceux de l'heure vraie, comme les droits. */
export async function offrirLicence(tx: Tx, qui: string, d: { ecole: string; eleves: number; duree: Duree; date: string | null; motif: string }): Promise<{ etat: "offerte"; fin: string } | { etat: "deja" | "facture" | "date" }> {
  const l = t.licences;
  const debut = jourIso(new Date());
  const fin = lireFin(debut, d.duree, d.date);
  if (!fin || fin === debut) return { etat: "date" };
  // Le même verrou que la facture d'un renouvellement : deux clics donnent une licence.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('factures-ecole'))`);
  const actuelle = await licenceDe(tx, d.ecole);
  if (actuelle && actuelle.fin >= debut) return { etat: "deja" };
  const [ligne] = await tx.insert(l).values({ schoolId: d.ecole, seats: d.eleves, pricePerSeatCents: 0, startsOn: debut, endsOn: fin, status: "active" }).onConflictDoNothing().returning({ id: l.id });
  if (!ligne) return { etat: "facture" };
  await noter(tx, qui, d.ecole, "note", `${f("offerteNote", { date: dateLongue(fin) })} ${d.motif}`);
  return { etat: "offerte", fin };
}

/** L'adresse de facturation, sinon celle de la direction. */
export async function adresseEcole(tx: Tx, ecole: string): Promise<{ nom: string; courriel: string | null }> {
  const [e] = await tx.select({ nom: t.schools.name, a: t.schools.billingEmail, b: t.billingCustomers.billingEmail }).from(t.schools).leftJoin(t.billingCustomers, eq(t.billingCustomers.schoolId, t.schools.id)).where(eq(t.schools.id, ecole));
  const facturation = e?.a ?? e?.b;
  if (e && facturation) return { nom: e.nom, courriel: facturation };
  const [d] = await tx
    .select({ courriel: t.users.email })
    .from(t.memberships)
    .innerJoin(t.users, eq(t.users.id, t.memberships.userId))
    .where(and(eq(t.memberships.schoolId, ecole), eq(t.memberships.role, "direction"), eq(t.memberships.status, "actif"), eq(t.users.status, "actif")))
    .orderBy(t.memberships.createdAt)
    .limit(1);
  return { nom: e?.nom ?? "", courriel: d?.courriel ?? null };
}
