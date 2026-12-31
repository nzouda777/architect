import "server-only";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { route } from "@/routes";
import { avecSysteme, t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { momentLocal } from "@/server/temps-de-jeu";
import { paiementOuvert } from "./abonnement";
import { adresseRetour, cleCourte, sessionUnique } from "./carte";
import { passerelle, passerelleOuverte, type PaiementLu } from "./passerelle";
import { ecrireRemboursements, synchroniser, type Constat } from "./synchroniser";

// La licence d'une école : une facture, payée une seule fois, par carte ou par virement.
// Par carte, l'argent est lu chez Stripe avant d'écrire. Par virement, une personne de l'équipe le confirme : Stripe ne reçoit pas de virement en dollars canadiens.
// Dans les deux cas, la facture est verrouillée : le premier paiement ouvre la licence, tout paiement de plus est rendu.

export type FactureEcole = typeof t.invoices.$inferSelect;
export const A_PAYER = ["ouverte", "echec"] as const;
export const estAPayer = (f: Pick<FactureEcole, "status">): boolean => (A_PAYER as readonly string[]).includes(f.status);

/** La seule facture à payer d'une école. En demander une autre annule celle-ci. */
export async function factureOuverte(tx: Tx, ecole: string): Promise<{ facture: FactureEcole; places: number; debut: string; fin: string } | null> {
  const [f, l] = [t.invoices, t.licences];
  const [x] = await tx.select({ facture: f, places: l.seats, debut: l.startsOn, fin: l.endsOn }).from(f).innerJoin(l, eq(l.id, f.licenceId)).where(and(eq(l.schoolId, ecole), eq(l.status, "a_payer"), inArray(f.status, [...A_PAYER]))).orderBy(sql`${f.issuedAt} desc`).limit(1);
  return x ?? null;
}

/** Une licence payée s'ouvre ici, et nulle part ailleurs. La facture est déjà verrouillée par l'appelant. */
async function ouvrirLicence(tx: Tx, f: FactureEcole, paiement: { le: Date; method: "carte" | "virement"; fin4?: string | null; stripe?: string }): Promise<void> {
  await tx.update(t.invoices).set({ status: "payee", paidAt: paiement.le, method: paiement.method, cardLast4: paiement.fin4 ?? null, ...(paiement.stripe ? { stripeInvoiceId: paiement.stripe } : {}), updatedAt: new Date() }).where(eq(t.invoices.id, f.id));
  if (f.licenceId) await tx.update(t.licences).set({ status: "active", updatedAt: new Date() }).where(and(eq(t.licences.id, f.licenceId), eq(t.licences.status, "a_payer")));
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const motif = "paiement d'une licence relu chez Stripe";
const resteDe = (p: PaiementLu) => p.cents - p.remboursements.filter((r) => r.etat !== "refuse").reduce((n, r) => n + r.cents, 0);

/** Écrit un paiement lu chez Stripe. `surplus` : la facture n'attendait pas cet argent. */
async function noterPaiement(tx: Tx, client: string, p: PaiementLu): Promise<"note" | "surplus"> {
  const f = t.invoices;
  if (!UUID.test(p.facture)) return "surplus";
  const [x] = await tx.select().from(f).where(and(eq(f.id, p.facture), eq(f.customerId, client))).for("update");
  if (!x) return "surplus";
  if (x.stripeInvoiceId !== p.id) {
    if (!estAPayer(x) || x.totalCents !== p.cents || resteDe(p) <= 0) return "surplus";
    await ouvrirLicence(tx, x, { le: p.le, method: "carte", fin4: p.fin4, stripe: p.id });
  }
  await ecrireRemboursements(tx, x.id, p);
  const rendu = p.remboursements.filter((r) => r.etat === "rembourse").reduce((n, r) => n + r.cents, 0);
  if (rendu < p.cents) {
    // Une banque peut refuser un remboursement après l'avoir accepté : la facture redevient payée. La licence, elle, se rend à la main.
    await tx.update(f).set({ status: "payee", updatedAt: new Date() }).where(and(eq(f.id, x.id), eq(f.status, "remboursee")));
    return "note";
  }
  await tx.update(f).set({ status: "remboursee", updatedAt: new Date() }).where(and(eq(f.id, x.id), eq(f.status, "payee")));
  // Tout est rendu : la licence s'arrête, sauf pour un double paiement.
  const [double] = await tx.select({ id: t.refunds.id }).from(t.refunds).where(and(eq(t.refunds.invoiceId, x.id), eq(t.refunds.status, "rembourse"), eq(t.refunds.reason, "double_paiement"))).limit(1);
  if (!double && x.licenceId) await tx.update(t.licences).set({ status: "annulee", updatedAt: new Date() }).where(and(eq(t.licences.id, x.licenceId), eq(t.licences.status, "active")));
  return "note";
}

/** Rend un paiement que rien n'attendait, une seule fois, et l'écrit une seule fois au journal. */
async function rendreSurplus(x: PaiementLu): Promise<void> {
  const demande = `surplus-${x.id}`;
  const deja = x.remboursements.find((r) => r.demande === demande);
  const cents = deja?.cents ?? resteDe(x);
  if (cents <= 0) return;
  if (!deja) await (await passerelleOuverte()).rembourser({ facture: x.id, cents, demande });
  const j = t.auditLog;
  await avecSysteme("paiement en trop rendu", async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${demande}))`);
    const vu = await tx.select({ id: j.id }).from(j).where(and(eq(j.action, "paiement_en_trop_rendu"), sql`${j.after}->>'paiement' = ${x.id}`)).limit(1);
    if (!vu.length) await tx.insert(j).values({ actorKind: "systeme", action: "paiement_en_trop_rendu", targetKind: "facture", targetId: UUID.test(x.facture) ? x.facture : null, after: { paiement: x.id, rendu_cents: cents } });
  });
}

/**
 * Relit les paiements d'une école et écrit ce qui est vrai. `null` : ce client n'est pas une école.
 * Rejoué, en double ou dans le désordre, le résultat est le même : un paiement de trop porte la même demande de remboursement.
 */
export async function accorderEcole(stripe: string): Promise<Constat | null> {
  const c = t.billingCustomers;
  const [client] = await avecSysteme(motif, (tx) => tx.select({ id: c.id }).from(c).where(and(eq(c.stripeCustomerId, stripe), isNotNull(c.schoolId))));
  if (!client) return null;
  const p = await passerelleOuverte();
  const factures = new Map<string, string>();
  for (const x of (await p.paiementsDe(stripe)).sort((a, b) => a.le.getTime() - b.le.getTime() || (a.id < b.id ? -1 : 1))) {
    if ((await avecSysteme(motif, (tx) => noterPaiement(tx, client.id, x))) === "note") factures.set(x.id, x.facture);
    else await rendreSurplus(x);
  }
  return { connu: true, factures };
}
/** Relit n'importe quel client, personne ou école. */
export const relire = async (client: string): Promise<Constat> => (await accorderEcole(client)) ?? synchroniser(client);

// ---------------------------------------------------------------- Payer par carte

export type SessionLicence = { etat: "prete"; secret: string; session: string } | { etat: "ferme" | "absent" | "payee" | "ecart" };

/** Le client de Stripe d'une école. Les taxes suivent la province de la facture. */
async function garderClientEcole(ecole: string, province: FactureEcole["province"]): Promise<string> {
  const c = t.billingCustomers;
  const p = await passerelleOuverte();
  const [l] = await avecSysteme("client d'une école", (tx) => tx.select().from(c).where(eq(c.schoolId, ecole)));
  if (!l) throw new Error("École sans facturation");
  const infos = { courriel: l.billingEmail, province, codePostal: l.postalCode };
  if (!l.stripeCustomerId) {
    const id = await p.creerClient({ cle: `ecole-${cleCourte(l.id, JSON.stringify(infos))}`, ...infos });
    const [garde] = await avecSysteme("client d'une école", (tx) => tx.update(c).set({ stripeCustomerId: sql`coalesce(${c.stripeCustomerId}, ${id})`, updatedAt: sql`now()` }).where(eq(c.id, l.id)).returning({ id: c.stripeCustomerId }));
    if (garde!.id === id) return id;
    l.stripeCustomerId = garde!.id;
  }
  await p.modifierClient(l.stripeCustomerId!, infos);
  return l.stripeCustomerId!;
}

export async function preparerLicence(ecole: string): Promise<SessionLicence> {
  if (!(await paiementOuvert())) return { etat: "ferme" };
  const lire = () => avecSysteme("facture d'une école à payer", (tx) => factureOuverte(tx, ecole));
  const avant = await lire();
  if (!avant) return { etat: "absent" };
  const client = await garderClientEcole(ecole, avant.facture.province);
  // Un message perdu ne doit pas permettre de payer deux fois : Stripe a le dernier mot.
  await accorderEcole(client);
  const x = await lire();
  if (!x) return { etat: "payee" };
  const p = await passerelleOuverte();
  const { id, totalCents, subtotalCents } = x.facture;
  const s = await sessionUnique(client, id, (cle) => p.creerSessionLicence({ cle, client, facture: id, eleves: x.places, prixEleve: subtotalCents / x.places, nom: x.facture.description, retour: adresseRetour(route("EcoPaye")) }));
  if (s.total !== null && s.total !== totalCents) {
    // Stripe calcule une autre taxe que la facture envoyée : on ne prend jamais un autre montant que celui de la facture.
    await p.fermerSession(s.id);
    console.error("Licence d'école : le total de Stripe n'est pas celui de la facture");
    return { etat: "ecart" };
  }
  return { etat: "prete", secret: s.secret!, session: s.id };
}

export type SuiteLicence = { etat: "carte" | "attente" | "inconnue" } | { etat: "ok"; facture: string };
/** L'écran d'attente. La réponse vient de la base, après une relecture chez Stripe si le message tarde. */
export async function suivreLicence(ecole: string, session: string): Promise<SuiteLicence> {
  const c = await clientStripe(ecole);
  if (!c) return { etat: "inconnue" };
  const s = await (await passerelleOuverte()).lireSession(session);
  if (!s || s.client !== c || s.but !== "licence" || s.etat === "expiree") return { etat: "inconnue" };
  if (s.etat === "ouverte") return { etat: "carte" };
  const payee = async () => (await avecSysteme("facture d'une école payée", (tx) => tx.select({ etat: t.invoices.status }).from(t.invoices).where(eq(t.invoices.id, s.empreinte))))[0]?.etat === "payee";
  if (!(await payee())) await accorderEcole(c);
  return (await payee()) ? { etat: "ok", facture: s.empreinte } : { etat: "attente" };
}

const clientStripe = async (ecole: string): Promise<string | null> => (await avecSysteme("client d'une école", (tx) => tx.select({ id: t.billingCustomers.stripeCustomerId }).from(t.billingCustomers).where(eq(t.billingCustomers.schoolId, ecole))))[0]?.id ?? null;
/** Stripe ne répond pas : une école peut quand même demander sa facture ou virer. Un paiement de trop sera rendu par la tâche. */
async function siPossible(faire: () => Promise<unknown>): Promise<void> {
  try {
    await faire();
  } catch (e) {
    console.error("Licence d'école : relecture chez Stripe remise à plus tard", e instanceof Error ? e.name : "");
  }
}
export async function relireEcole(ecole: string): Promise<void> {
  const c = await clientStripe(ecole);
  if (c && (await passerelle())) await siPossible(() => accorderEcole(c));
}
/** Ferme les pages de paiement ouvertes sur une autre facture que celle-ci, puis relit. `null` : toutes. */
export async function fermerSessionsEcole(ecole: string, garde: string | null): Promise<void> {
  const c = await clientStripe(ecole);
  const p = c ? await passerelle() : null;
  if (!c || !p) return;
  await siPossible(async () => {
    for (const s of await p.sessionsOuvertes(c)) if (s.empreinte !== garde) await p.fermerSession(s.id);
    await accorderEcole(c);
  });
}

// ---------------------------------------------------------------- Virement, confirmé par l'équipe

export type Virement = { etat: "recu"; numero: string; cents: number; ecole: string } | { etat: "deja" } | { etat: "annulee" };
/** Avant d'écrire : un paiement par carte déjà fait passe d'abord, et plus aucune page de paiement ne reste ouverte. Hors transaction. */
export async function preparerVirement(facture: string): Promise<void> {
  const [x] = await avecSysteme("virement d'une école", (tx) => tx.select({ ecole: t.billingCustomers.schoolId }).from(t.invoices).innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.invoices.customerId)).where(eq(t.invoices.id, facture)));
  if (x?.ecole) await fermerSessionsEcole(x.ecole, null);
}
/** Sous l'identité de l'équipe, avec le journal dans la même transaction. */
export async function noterVirement(tx: Tx, facture: string): Promise<Virement> {
  const f = t.invoices;
  const [x] = await tx.select().from(f).where(eq(f.id, facture)).for("update");
  const [l] = x?.licenceId ? await tx.select({ ecole: t.licences.schoolId }).from(t.licences).where(eq(t.licences.id, x.licenceId)) : [];
  if (!x || !l || x.status === "annulee") return { etat: "annulee" };
  if (!estAPayer(x)) return { etat: "deja" };
  await ouvrirLicence(tx, x, { le: new Date(), method: "virement" });
  return { etat: "recu", numero: x.number, cents: x.totalCents, ecole: l.ecole };
}

/** Échéance dépassée : la facture reste payable, la licence reste fermée. */
export const enRetard = (f: Pick<FactureEcole, "status" | "dueAt">): boolean => estAPayer(f) && f.dueAt !== null && momentLocal(f.dueAt).jour < momentLocal(maintenant()).jour;

/** Les écoles qui ont une facture ouverte et une page de paiement déjà ouverte un jour : la tâche les relit. */
export const ecolesARelire = () =>
  avecSysteme("écoles à relire chez Stripe", (tx) =>
    tx.selectDistinct({ stripe: sql<string>`${t.billingCustomers.stripeCustomerId}` }).from(t.invoices).innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.invoices.customerId)).where(and(isNotNull(t.billingCustomers.schoolId), isNotNull(t.billingCustomers.stripeCustomerId), inArray(t.invoices.status, [...A_PAYER]))).limit(200),
  );
