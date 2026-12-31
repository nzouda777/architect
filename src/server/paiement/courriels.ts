import "server-only";
import { and, eq, gt, gte, inArray, isNotNull, isNull, notExists, or, sql, type SQL } from "drizzle-orm";
import { melArret, melEchec, melFacture, melLicence, melRecu, melRemb, melRembRefus, melRenouv } from "@/ecrans/mel/contenus";
import type { Contenu } from "@/ecrans/mel/rendre";
import { detaillerTaxes, ecrireCents, ecrireTaxe } from "@/ecrans/site/licence";
import { ecrireJour, jourMois } from "@/i18n/dates-prof";
import { dateLongue } from "@/i18n/echeance";
import { route } from "@/routes";
import { adressePage } from "@/server/acces/courriels";
import { mettreEnFile, viderFile, type AEnvoyer } from "@/server/courrier/file";
import { signature } from "@/server/courrier/habits";
import { poster } from "@/server/courrier/poster";
import { avecSysteme, t, type Tx } from "@/server/db";
import { mesEnfants } from "@/server/fam/lectures";
import { droits } from "./droits";
import { avecTaxes, dernierJour } from "./lectures";
import { rappelsAEnvoyer } from "./rappels";
import { ecrireEssaisCourts } from "./relances";
import { DETAIL_ECOLE, lireReponse } from "./refus";

// Les courriels de paiement. Aucun n'est lancé par un message de Stripe ni par un clic : on lit ce que la base sait, et on en déduit ce qui est dû.
// Un événement en double, en retard ou rattrapé trouve la même ligne dans `email_log`, avec la même clé : le courriel part une seule fois.
// Ce sont des courriels de service : ils n'ont pas de désabonnement, et ne vendent rien.

const JOUR = 86_400_000;
/** Un vieil événement ne s'annonce plus : rien ne part en masse le jour de la mise en service. */
const RECENT_JOURS = 3;
const [f, s, c, r, u, l] = [t.invoices, t.subscriptions, t.billingCustomers, t.refunds, t.users, t.licences];

/** Ce qu'on regarde : un client de Stripe, une personne, une école, une facture, ou tout le monde. */
export type Portee = { client: string } | { personne: string } | { ecole: string } | { facture: string } | "tous";

async function dus(tx: Tx, o: Portee, rappels: Awaited<ReturnType<typeof rappelsAEnvoyer>>): Promise<AEnvoyer[]> {
  const depuis = new Date(Date.now() - RECENT_JOURS * JOUR);
  const ici: SQL | undefined = o === "tous" ? undefined : "client" in o ? eq(c.stripeCustomerId, o.client) : "personne" in o ? eq(c.userId, o.personne) : "ecole" in o ? eq(c.schoolId, o.ecole) : eq(f.id, o.facture);
  const actif = eq(u.status, "actif");
  const lignes: AEnvoyer[] = [];
  const factures = await tx
    .select({ id: f.id, etat: f.status, personne: c.userId, licence: f.licenceId, stripe: f.stripeInvoiceId, abo: s.status, payee: f.paidAt, emise: f.issuedAt, total: f.totalCents, grace: s.graceUntil })
    .from(f)
    .innerJoin(c, eq(c.id, f.customerId))
    .leftJoin(u, eq(u.id, c.userId))
    .leftJoin(s, eq(s.id, f.subscriptionId))
    .where(and(ici, or(actif, isNotNull(c.schoolId)), inArray(f.status, ["payee", "echec", "ouverte"]), or(gte(f.paidAt, depuis), gte(f.issuedAt, new Date(Date.now() - 20 * JOUR)))));
  for (const x of factures) {
    const recente = x.payee !== null && x.payee >= depuis;
    if (x.licence) {
      if (x.etat === "payee" && recente) lignes.push({ gabarit: "recuEcole", personne: null, objet: x.id, cle: `acquittee:${x.id}` });
      if (x.etat === "ouverte" && x.emise >= depuis) lignes.push({ gabarit: "factureEcole", personne: null, objet: x.id, cle: `facture:${x.id}` });
    } else if (x.personne && x.stripe) {
      if (x.etat === "payee" && recente && x.total > 0) lignes.push({ gabarit: "recu", personne: x.personne, objet: x.id, cle: `recu:${x.id}` });
      if (x.etat === "echec" && x.abo === "echec" && x.grace) lignes.push({ gabarit: "echec", personne: x.personne, objet: x.id, cle: `echec:${x.id}` });
    }
  }
  const parAbonnement = o !== "tous" && "facture" in o ? sql`${s.id} = (select subscription_id from invoices where id = ${o.facture}::uuid)` : ici;
  const e = t.emailLog;
  const arrets = await tx
    .select({ id: s.id, personne: c.userId, arret: s.cancelAt, etat: s.status })
    .from(s)
    .innerJoin(c, eq(c.id, s.customerId))
    .innerJoin(u, and(eq(u.id, c.userId), actif))
    .where(
      and(
        parAbonnement,
        isNotNull(s.stripeSubscriptionId),
        or(
          and(eq(s.status, "actif"), isNotNull(s.cancelAt), gt(s.cancelAt, new Date())),
          // Fini sans annonce : un échec jamais réglé, ou un arrêt immédiat. Un doublon retiré, un premier essai jamais payé ou un remboursement total s'annoncent autrement.
          and(
            eq(s.status, "arrete"),
            gte(s.endedAt, depuis),
            notExists(tx.select({ x: sql`1` }).from(e).where(sql`${e.dedupeKey} like 'arret:' || ${s.id}::text || ':%'`)),
            sql`exists (select 1 from invoices i where i.subscription_id = ${s.id} and i.status in ('payee', 'echec', 'annulee'))`,
            sql`not exists (select 1 from invoices i where i.subscription_id = ${s.id} and i.status = 'remboursee' and i.updated_at >= ${depuis.toISOString()}::timestamptz)`,
            sql`not exists (select 1 from subscriptions autre where autre.customer_id = ${s.customerId} and autre.plan = ${s.plan} and autre.id <> ${s.id} and autre.status in ('actif', 'echec'))`,
          ),
        ),
      ),
    );
  for (const x of arrets) lignes.push({ gabarit: "arret", personne: x.personne, objet: x.id, cle: `arret:${x.id}:${x.etat === "arrete" ? "fin" : x.arret!.toISOString().slice(0, 10)}` });
  const rendus = await tx
    .select({ id: r.id, etat: r.status, personne: c.userId, ecole: c.schoolId })
    .from(r)
    .innerJoin(f, eq(f.id, r.invoiceId))
    .innerJoin(c, eq(c.id, f.customerId))
    .leftJoin(u, eq(u.id, c.userId))
    .where(and(ici, or(actif, isNotNull(c.schoolId)), gte(sql`coalesce(${r.handledAt}, ${r.createdAt})`, depuis), or(eq(r.status, "rembourse"), and(eq(r.status, "transmis"), isNotNull(r.stripeRefundId)), and(eq(r.status, "refuse"), isNull(r.stripeRefundId), isNotNull(r.handledBy)))));
  for (const x of rendus) {
    const refus = x.etat === "refuse";
    lignes.push({ gabarit: `${refus ? "refusRemboursement" : "remboursement"}${x.ecole ? "Ecole" : ""}`, personne: x.ecole ? null : x.personne, objet: x.id, cle: `${refus ? "remb-refus" : "remb"}:${x.id}` });
  }
  for (const x of rappels) lignes.push({ gabarit: "renouvellement", personne: x.personne, objet: x.abonnement, cle: x.cle });
  return lignes;
}

// ---------------------------------------------------------------- Le contenu, relu au moment de l'envoi

type Pret = { a: string; contenu: Contenu };
const lire = <T>(faire: (tx: Tx) => Promise<T>) => avecSysteme("contenu d'un courriel de paiement", faire);
const commun = (chemin: string) => ({ signature: signature(), adresse: adressePage(chemin) });

/** À qui l'on écrit. Le prénom de l'enfant : à l'adresse du compte seulement, et s'il est seul. L'adresse de facturation peut être celle d'un bureau. */
async function destinataire(tx: Tx, client: string, offre?: "famille" | "pro") {
  const [x] = await tx.select({ a: c.billingEmail, nom: u.name, courriel: u.email, personne: c.userId, ecole: c.schoolId, fin4: c.cardLast4, province: c.province }).from(c).leftJoin(u, eq(u.id, c.userId)).where(eq(c.id, client));
  if (!x) return null;
  if (x.ecole) {
    // Le nom de la direction, seulement si c'est elle qui reçoit la facture.
    const m = t.memberships;
    const [d] = await tx.select({ nom: u.name }).from(m).innerJoin(u, eq(u.id, m.userId)).where(and(eq(m.schoolId, x.ecole), eq(m.role, "direction"), eq(m.status, "actif"), eq(u.email, x.a))).limit(1);
    return { ...x, nom: d?.nom ?? null, enfant: null };
  }
  const enfants = offre === "famille" && x.personne && x.a === x.courriel ? await mesEnfants(tx, x.personne) : [];
  return { ...x, enfant: enfants.length === 1 ? enfants[0]!.prenom : null };
}
type Facture = typeof f.$inferSelect;
const comptes = (x: Facture) => {
  const montants = { TPS: x.gstCents, TVH: x.hstCents, TVQ: x.qstCents, TVP: x.qstCents };
  return {
    sousTotal: ecrireCents(x.subtotalCents),
    credit: x.creditCents ? `−${ecrireCents(x.creditCents)}` : null,
    taxes: detaillerTaxes(x.subtotalCents - x.creditCents, x.province).map((y) => ({ nom: ecrireTaxe(y), montant: ecrireCents(montants[y.nom]) })),
    total: ecrireCents(x.totalCents),
  };
};

const CONTENUS: Record<string, { sansCompte?: boolean; preparer: (objet: string) => Promise<Pret | null> }> = {
  recu: {
    preparer: (id) =>
      lire(async (tx) => {
        const [x] = await tx.select({ f, s }).from(f).innerJoin(s, eq(s.id, f.subscriptionId)).where(and(eq(f.id, id), eq(f.status, "payee")));
        const d = x && (await destinataire(tx, x.f.customerId));
        if (!x || !d) return null;
        const suite = x.s.status === "actif" && !x.s.cancelAt ? x.s.currentPeriodEnd : null;
        return { a: d.a, contenu: melRecu({ ...commun(route("AboRecu", { numero: x.f.number })), ...comptes(x.f), offre: x.s.plan, rythme: x.s.interval, prochain: suite ? ecrireJour(suite) : null }) };
      }),
  },
  echec: {
    preparer: (id) =>
      lire(async (tx) => {
        const [x] = await tx.select({ f, s }).from(f).innerJoin(s, eq(s.id, f.subscriptionId)).where(and(eq(f.id, id), eq(f.status, "echec"), eq(s.status, "echec")));
        const d = x && (await destinataire(tx, x.f.customerId, x.s.plan));
        if (!x?.s.graceUntil || !d) return null;
        const le = x.s.currentPeriodStart ?? x.f.issuedAt;
        return { a: d.a, contenu: melEchec({ ...commun(route(x.s.plan === "pro" ? "PrfAbonnement" : "AboEchec")), nom: d.nom, enfant: d.enfant, total: ecrireCents(x.f.totalCents), date: jourMois(le), jusque: jourMois(x.s.graceUntil), essais: ecrireEssaisCourts(le, x.s.nextRetryAt) }) };
      }),
  },
  renouvellement: {
    preparer: (id) =>
      lire(async (tx) => {
        const [x] = await tx.select().from(s).where(and(eq(s.id, id), eq(s.status, "actif"), isNull(s.cancelAt)));
        const d = x && (await destinataire(tx, x.customerId));
        if (!x?.currentPeriodEnd || !d) return null;
        return { a: d.a, contenu: melRenouv({ ...commun(route(x.plan === "pro" ? "PrfAbonnement" : "AboGestion")), nom: d.nom, total: ecrireCents(avecTaxes(x.priceCents, d.province)), date: jourMois(x.currentPeriodEnd), dateLongue: ecrireJour(x.currentPeriodEnd), fin4: d.fin4 }) };
      }),
  },
  arret: {
    preparer: (id) =>
      lire(async (tx) => {
        const [x] = await tx.select().from(s).where(eq(s.id, id));
        const d = x && (await destinataire(tx, x.customerId, x.plan));
        // Reprise avant l'envoi : l'annonce n'est plus vraie.
        if (!x || !d || (x.status !== "arrete" && !x.cancelAt)) return null;
        const ecole = x.plan === "pro" && d.personne !== null && (await droits(tx, { userId: d.personne }, new Date())).enseignant === "ecole";
        return { a: d.a, contenu: melArret({ ...commun(route(x.plan === "pro" ? "PrfAccueil" : "FamAccueil")), nom: d.nom, enfant: d.enfant, jusque: x.status !== "arrete" && x.cancelAt ? dernierJour(x.cancelAt) : null, ecole }) };
      }),
  },
  remboursement: { preparer: remboursement },
  remboursementEcole: { sansCompte: true, preparer: remboursement },
  refusRemboursement: { preparer: refus },
  refusRemboursementEcole: { sansCompte: true, preparer: refus },
  factureEcole: { sansCompte: true, preparer: (id) => lire((tx) => factureEcole(tx, id)) },
  recuEcole: {
    sansCompte: true,
    preparer: (id) =>
      lire(async (tx) => {
        const [x] = await tx.select({ f, fin: l.endsOn }).from(f).innerJoin(l, eq(l.id, f.licenceId)).where(and(eq(f.id, id), eq(f.status, "payee")));
        const d = x && (await destinataire(tx, x.f.customerId));
        return x && d ? { a: d.a, contenu: melLicence({ ...commun(route("EcoFacture", { numero: x.f.number })), ...comptes(x.f), numero: x.f.number, ligne: x.f.description, fin: dateLongue(x.fin) }) } : null;
      }),
  },
};
export async function factureEcole(tx: Tx, id: string): Promise<Pret | null> {
  const [x] = await tx.select({ f, places: l.seats, debut: l.startsOn, ecole: t.schools.name }).from(f).innerJoin(l, eq(l.id, f.licenceId)).innerJoin(t.schools, eq(t.schools.id, l.schoolId)).where(and(eq(f.id, id), inArray(f.status, ["ouverte", "echec"])));
  const d = x && (await destinataire(tx, x.f.customerId));
  if (!x?.f.dueAt || !d) return null;
  return { a: d.a, contenu: melFacture({ ...commun(route("EcoFacture", { numero: x.f.number })), nom: d.nom, numero: x.f.number, ecole: x.ecole, total: ecrireCents(x.f.totalCents), annee: x.debut.slice(0, 4), eleves: x.places, avant: dateLongue(x.f.dueAt) }) };
}
/** À la demande de l'équipe, à l'adresse qu'elle voit. Un second envoi est voulu : pas de clé. */
export async function envoyerFactureEcole(id: string, a: string): Promise<void> {
  const p = signature() ? await lire((tx) => factureEcole(tx, id)) : null;
  if (p) await poster("factureEcole", a, p.contenu);
}
function remboursement(id: string): Promise<Pret | null> {
  return lire(async (tx) => {
    const [x] = await tx.select({ r, f, s }).from(r).innerJoin(f, eq(f.id, r.invoiceId)).leftJoin(s, eq(s.id, f.subscriptionId)).where(and(eq(r.id, id), inArray(r.status, ["transmis", "rembourse"])));
    const d = x && (await destinataire(tx, x.f.customerId, x.s?.plan));
    if (!x || !d) return null;
    const tout = x.f.status === "remboursee" && x.r.reason !== "double_paiement";
    const suite = d.ecole ? (tout ? "licence" : null) : x.r.details === DETAIL_ECOLE ? null : tout ? "gratuit" : x.s && x.s.status !== "arrete" ? "garde" : null;
    return { a: d.a, contenu: melRemb({ ...commun(route(d.ecole ? "EcoLicence" : x.s?.plan === "pro" ? "PrfAccueil" : "FamAccueil")), nom: d.nom, enfant: d.enfant, montant: ecrireCents(x.r.amountCents), fin4: x.f.cardLast4, suite }) };
  });
}
function refus(id: string): Promise<Pret | null> {
  return lire(async (tx) => {
    const [x] = await tx.select({ r, f }).from(r).innerJoin(f, eq(f.id, r.invoiceId)).where(and(eq(r.id, id), eq(r.status, "refuse")));
    const d = x && (await destinataire(tx, x.f.customerId));
    const raison = x && lireReponse(x.r.details);
    return x && d && raison ? { a: d.a, contenu: melRembRefus({ ...commun(route("Contact")), nom: d.nom, montant: ecrireCents(x.f.totalCents), date: ecrireJour(x.f.paidAt ?? x.f.issuedAt), raison }) } : null;
  });
}

/** Met en file ce qui est dû, puis l'envoie. Se rejoue sans dommage. */
export async function annoncer(o: Portee): Promise<{ nouveaux: number; envoyes: number; echecs: number }> {
  const bilan = { nouveaux: 0, envoyes: 0, echecs: 0 };
  // En ligne sans vendeur complet, aucun courriel de paiement ne sort.
  if (!signature()) return bilan;
  const rappels = o === "tous" ? await rappelsAEnvoyer() : [];
  const lignes = await avecSysteme("courriels de paiement dus", async (tx) => {
    const x = await dus(tx, o, rappels);
    bilan.nouveaux = x.length ? await mettreEnFile(tx, x) : 0;
    return x;
  });
  if (o !== "tous" && !bilan.nouveaux) return bilan;
  const gabarits = o === "tous" ? Object.keys(CONTENUS) : [...new Set(lignes.map((x) => x.gabarit))];
  for (const g of gabarits) {
    const { sansCompte, preparer } = CONTENUS[g]!;
    const n = await viderFile(
      g,
      async (x) => {
        const p = x.objet ? await preparer(x.objet) : null;
        return p && poster(g, p.a, p.contenu, x.cle);
      },
      { sansCompte, duree: o === "tous" ? 5_000 : 10_000 },
    );
    bilan.envoyes += n.envoyes;
    bilan.echecs += n.echecs;
  }
  return bilan;
}
/** Après un geste ou un message : un courriel raté ne fait jamais échouer ce qui est déjà écrit. La tâche de dix minutes le reprend. */
export async function annoncerSansBloquer(o: Portee): Promise<void> {
  try {
    await annoncer(o);
  } catch (e) {
    console.error("Courriels de paiement remis à plus tard", e instanceof Error ? e.name : "");
  }
}
