import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { calculerDevis, periodeSuivante, PRIX, type Offre, type Rythme } from "@/ecrans/pay/prix";
import type { Province } from "@/ecrans/site/licence";
import { avecSysteme, t } from "@/server/db";
import { estArrete } from "@/server/securite/drapeaux";
import { adresseRetour, cleCourte, sessionDe, sessionUnique, tranche } from "./carte";
import { clientDe, noterRaison, relieDe, vivantDe, type Abonnement } from "./client";
import { droits } from "./droits";
import { PaiementRefuse, passerelle, passerelleOuverte } from "./passerelle";
import { synchroniser } from "./synchroniser";

// Les gestes d'une personne sur son abonnement. Le prix, la taxe et l'offre viennent d'ici ou de Stripe, jamais du navigateur.
// Rien n'est ouvert ici : chaque geste finit par une relecture chez Stripe.

export const MERCI: Record<Offre, string> = { famille: "/famille/abonnement/merci", pro: "/enseignant/abonnement/merci" };

/** Le paiement est-il ouvert ? Fermé sans clé en ligne, ou arrêté par l'équipe. */
export const paiementOuvert = async (): Promise<boolean> => (await passerelle()) !== null && !(await estArrete("paiement"));

export interface DemandeAbonnement {
  offre: Offre;
  rythme: Rythme;
  courriel: string;
  province: Province;
  codePostal: string;
  code: string;
}
export interface DevisLu {
  sousTotal: number;
  rabais: number;
  /** Une ligne par taxe. `nom` nul : Stripe donne un autre total que nos taux, on montre alors le sien. */
  taxes: { nom: string | null; taux: number; cents: number }[];
  total: number;
}
export type Preparation = { etat: "prete"; secret: string; session: string; devis: DevisLu; code: "aucun" | "applique" | "inconnu"; prochain: string } | { etat: "ferme" } | { etat: "deja" } | { etat: "ecole" };

async function garderClient(userId: string, d: DemandeAbonnement): Promise<string> {
  const p = await passerelleOuverte();
  const c = t.billingCustomers;
  const avant = await clientDe(userId);
  const valeurs = { billingEmail: d.courriel, province: d.province, postalCode: d.codePostal, updatedAt: sql`now()` };
  const [ligne] = await avecSysteme("client d'un nouvel abonnement", (tx) => tx.insert(c).values({ userId, ...valeurs }).onConflictDoUpdate({ target: c.userId, set: valeurs }).returning());
  const infos = { courriel: d.courriel, province: d.province, codePostal: d.codePostal };
  if (ligne!.stripeCustomerId) {
    if (!avant || avant.billingEmail !== d.courriel || avant.province !== d.province || avant.postalCode !== d.codePostal) await p.modifierClient(ligne!.stripeCustomerId, infos);
    return ligne!.stripeCustomerId;
  }
  // Mêmes paramètres pour une même clé : sinon Stripe refuse. L'adresse est écrite juste après si une autre demande l'a créé.
  const id = await p.creerClient({ cle: `client-${cleCourte(ligne!.id, JSON.stringify(infos))}`, ...infos });
  const [garde] = await avecSysteme("client d'un nouvel abonnement", (tx) => tx.update(c).set({ stripeCustomerId: sql`coalesce(${c.stripeCustomerId}, ${id})`, updatedAt: sql`now()` }).where(eq(c.id, ligne!.id)).returning({ id: c.stripeCustomerId }));
  if (garde!.id !== id) await p.modifierClient(garde!.id!, infos);
  return garde!.id!;
}

export async function preparerAbonnement(userId: string, d: DemandeAbonnement): Promise<Preparation> {
  if (!(await paiementOuvert())) return { etat: "ferme" };
  if (await vivantDe(userId, d.offre)) return { etat: "deja" };
  if (d.offre === "pro" && (await ecolePaie(userId, new Date()))) return { etat: "ecole" };
  const p = await passerelleOuverte();
  const code = d.code.trim().toUpperCase();
  const prix = PRIX[d.offre][d.rythme];
  const promo = code ? await p.chercherPromo(code, prix) : null;
  const client = await garderClient(userId, d);
  // Un message perdu ne doit pas permettre de payer deux fois : Stripe a le dernier mot.
  if ((await p.lireClient(client)).abonnements.some((a) => a.offre === d.offre && (a.etat === "actif" || a.etat === "echec"))) {
    await synchroniser(client);
    return { etat: "deja" };
  }
  const empreinte = [d.offre, d.rythme, d.province, d.codePostal, promo?.id ?? ""].join("|");
  const s = await sessionUnique(client, empreinte, (cle) => p.creerSession({ cle, client, offre: d.offre, rythme: d.rythme, promo: promo?.id ?? null, empreinte, retour: adresseRetour(MERCI[d.offre]) }));
  if (s.sousTotal !== null && s.sousTotal !== prix) throw new Error("Le prix de Stripe n'est pas celui de l'application");
  const calcul = calculerDevis(d.offre, d.rythme, d.province, s.rabais ?? promo?.rabais ?? 0);
  const devis: DevisLu =
    s.total !== null && s.total !== calcul.total
      ? { sousTotal: calcul.sousTotal, rabais: calcul.rabais, taxes: [{ nom: null, taux: 0, cents: s.taxes ?? 0 }], total: s.total }
      : calcul;
  return { etat: "prete", secret: s.secret!, session: s.id, devis, code: !code ? "aucun" : promo ? "applique" : "inconnu", prochain: periodeSuivante(new Date(), d.rythme).toISOString() };
}

/** L'enseignant dont l'école paie déjà n'a rien à acheter. */
const ecolePaie = async (userId: string, maintenant: Date) => (await avecSysteme("droits d'un compte", (tx) => droits(tx, { userId }, maintenant))).enseignant === "ecole";

export type EtatSession = { etat: "attente" } | { etat: "ok" } | { etat: "carte" } | { etat: "inconnue" };
/** L'écran d'attente demande si c'est fait. La réponse vient de la base, ou d'une relecture chez Stripe si le message tarde. */
export async function suivreSession(userId: string, session: string, offre: Offre): Promise<EtatSession> {
  const s = await sessionDe(userId, session);
  if (!s || s.but !== "abonner") return { etat: "inconnue" };
  if (s.etat === "ouverte") return { etat: "carte" };
  if (s.etat === "expiree") return { etat: "inconnue" };
  if (await dernierRecu(userId, offre)) return { etat: "ok" };
  await synchroniser(s.client);
  return (await dernierRecu(userId, offre)) ? { etat: "ok" } : { etat: "attente" };
}

/** Le dernier paiement d'un abonnement encore vivant. */
export async function dernierRecu(userId: string, offre: Offre): Promise<{ facture: typeof t.invoices.$inferSelect; abonnement: Abonnement; courriel: string } | null> {
  const [f, s, c] = [t.invoices, t.subscriptions, t.billingCustomers];
  const [l] = await avecSysteme("dernier reçu d'un compte", (tx) =>
    tx.select({ facture: f, abonnement: s, courriel: c.billingEmail }).from(f).innerJoin(s, eq(s.id, f.subscriptionId)).innerJoin(c, eq(c.id, f.customerId)).where(and(eq(c.userId, userId), eq(s.plan, offre), inArray(s.status, ["actif", "echec"]), eq(f.status, "payee"))).orderBy(desc(f.issuedAt), desc(f.number)).limit(1),
  );
  return l ?? null;
}

// ---------------------------------------------------------------- Changer de rythme

/** Le même calcul pour l'aperçu et pour le paiement, toute la journée : le montant affiché est le montant pris. */
const dateDuCalcul = (a: Abonnement): Date => new Date(Math.max(a.currentPeriodStart?.getTime() ?? 0, Math.floor(Date.now() / 86_400_000) * 86_400_000));

export type ApercuLu = { etat: "pret"; sousTotal: number; credit: number; taxes: number; total: number; fin4: string | null; province: Province } | { etat: "deja" } | { etat: "absent" };
export async function apercuAnnuel(userId: string, offre: Offre): Promise<ApercuLu> {
  const r = await relieDe(userId, offre);
  if (!r) return { etat: "absent" };
  if (r.abonnement.interval === "an") return { etat: "deja" };
  const a = await (await passerelleOuverte()).apercuRythme(r.abonnement.stripeSubscriptionId, offre, "an", dateDuCalcul(r.abonnement));
  return { etat: "pret", ...a, fin4: r.client.cardLast4, province: r.client.province };
}
/** `vu` : le total affiché. Il ne fixe rien, il évite seulement de prendre un montant que la personne n'a pas vu. */
export async function passerAnnuel(userId: string, offre: Offre, vu: number): Promise<{ etat: "fait" | "deja" | "absent" | "montant" | "refus" | "ferme" | "arret" }> {
  if (!(await paiementOuvert())) return { etat: "ferme" };
  const r = await relieDe(userId, offre);
  if (!r) return { etat: "absent" };
  if (r.abonnement.interval === "an") return { etat: "deja" };
  if (r.abonnement.cancelAt || r.abonnement.status === "echec") return { etat: "arret" };
  const p = await passerelleOuverte();
  const [abo, le] = [r.abonnement.stripeSubscriptionId, dateDuCalcul(r.abonnement)];
  if ((await p.apercuRythme(abo, offre, "an", le)).total !== vu) return { etat: "montant" };
  try {
    await p.changerRythme(abo, offre, "an", le, `annuel-${cleCourte(abo, le.toISOString(), r.client.cardLast4 ?? "", tranche())}`);
  } catch (e) {
    if (e instanceof PaiementRefuse) return { etat: "refus" };
    throw e;
  }
  await synchroniser(r.client.stripeCustomerId);
  return { etat: "fait" };
}

// ---------------------------------------------------------------- Arrêter, reprendre

export async function arreter(userId: string, offre: Offre, raison: Exclude<Abonnement["cancelReason"], "ecole">): Promise<{ etat: "fait" | "absent" }> {
  const r = await relieDe(userId, offre);
  if (!r) return { etat: "absent" };
  const p = await passerelleOuverte();
  const abo = r.abonnement.stripeSubscriptionId;
  if (r.abonnement.status === "echec") {
    // La période n'est pas payée : on arrête tout de suite, et plus rien n'est demandé.
    await p.annuler(abo);
    for (const f of (await p.lireClient(r.client.stripeCustomerId)).factures) if (f.abonnement === abo && f.etat === "ouverte") await p.annulerFacture(f.id);
  } else await p.arreterEnFin(abo, raison);
  await synchroniser(r.client.stripeCustomerId);
  await noterRaison(r.abonnement.id, raison);
  return { etat: "fait" };
}
export async function reprendre(userId: string, offre: Offre): Promise<{ etat: "fait" | "absent" }> {
  const r = await relieDe(userId, offre);
  if (!r) return { etat: "absent" };
  if (r.abonnement.cancelAt) {
    await (await passerelleOuverte()).reprendre(r.abonnement.stripeSubscriptionId);
    await synchroniser(r.client.stripeCustomerId);
  }
  return { etat: "fait" };
}

/** Un compte fermé ne paie plus : arrêt immédiat, factures en retard annulées. Rend le nombre d'abonnements arrêtés. */
export async function arreterPourFermeture(userId: string): Promise<number> {
  const c = await clientDe(userId);
  if (!c?.stripeCustomerId) return 0;
  // Un paiement fait à l'instant, dont le message n'est pas encore arrivé, s'arrête aussi.
  await synchroniser(c.stripeCustomerId);
  let n = 0;
  for (const offre of ["famille", "pro"] as const) {
    const r = await relieDe(userId, offre);
    if (!r) continue;
    const p = await passerelleOuverte();
    const abo = r.abonnement.stripeSubscriptionId;
    await p.annuler(abo);
    for (const f of (await p.lireClient(r.client.stripeCustomerId)).factures) if (f.abonnement === abo && f.etat === "ouverte") await p.annulerFacture(f.id);
    await synchroniser(r.client.stripeCustomerId);
    n++;
  }
  return n;
}
