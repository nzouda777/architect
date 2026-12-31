import "server-only";
import type { Province } from "@/ecrans/site/licence";
import type { Offre, Rythme } from "@/ecrans/pay/prix";
import { modeLocal, reglages } from "@/server/securite/env";

// Tout ce que l'application demande à Stripe, avec nos mots. Deux réalisations derrière la même interface :
// `stripe.ts` (la bibliothèque officielle) et `essai.ts` (un double sur l'ordinateur de travail, jamais en ligne).
// Règle : aucun appel dans une transaction. On lit Stripe, puis on écrit la base.

export interface CarteLue {
  marque: string;
  fin4: string;
  mois: number;
  annee: number;
}
export interface AbonnementLu {
  id: string;
  /** `null` : un prix que l'application ne connaît pas. */
  offre: Offre | null;
  rythme: Rythme;
  prixCents: number;
  etat: "incomplet" | "actif" | "echec" | "arrete";
  debut: Date;
  fin: Date;
  /** Arrêt prévu. */
  arret: Date | null;
  finiLe: Date | null;
  cree: Date;
  carte: CarteLue | null;
}
export interface RemboursementLu {
  id: string;
  cents: number;
  etat: "transmis" | "rembourse" | "refuse";
  /** `refunds.id`, quand la demande vient de l'application. */
  demande: string | null;
}
export interface FactureLue {
  id: string;
  abonnement: string | null;
  etat: "brouillon" | "ouverte" | "payee" | "annulee";
  sousTotal: number;
  /** Temps rendu et rabais. */
  credit: number;
  tps: number;
  /** TVQ, ou TVP hors Québec. */
  tvq: number;
  tvh: number;
  total: number;
  debut: Date;
  fin: Date;
  emiseLe: Date;
  payeeLe: Date | null;
  essais: number;
  prochainEssai: Date | null;
  /** Les quatre derniers chiffres de la carte qui a payé. */
  fin4: string | null;
  remboursements: RemboursementLu[];
}
export interface EtatClient {
  abonnements: AbonnementLu[];
  factures: FactureLue[];
}
/** Un paiement unique réussi : la licence d'une école. */
export interface PaiementLu {
  id: string;
  /** `invoices.id`, posé par le serveur à la création de la session. */
  facture: string;
  cents: number;
  le: Date;
  fin4: string | null;
  remboursements: RemboursementLu[];
}
export type BoutDeSession = "abonner" | "carte" | "regler" | "licence";
export interface SessionLue {
  id: string;
  client: string;
  but: BoutDeSession;
  etat: "ouverte" | "finie" | "expiree";
  /** À donner au navigateur : il ouvre les champs de Stripe pour cette session seulement. */
  secret: string | null;
  /** Ce que la session vend : `offre|rythme|province|code…`. Deux demandes identiques partagent la même session. */
  empreinte: string;
  /** Moyen de paiement enregistré par une session « carte » finie. */
  moyen: string | null;
  sousTotal: number | null;
  rabais: number | null;
  /** `null` : Stripe ne connaît pas encore les taxes. */
  taxes: number | null;
  total: number | null;
}
export interface MessageLu {
  id: string;
  type: string;
  /** Client de Stripe concerné, ou de quoi le trouver. */
  client: string | null;
  charge: string | null;
  /** Facture de Stripe visée, pour la relier au message. */
  facture: string | null;
  session: string | null;
}
export interface Apercu {
  sousTotal: number;
  credit: number;
  taxes: number;
  total: number;
}
/** La banque a dit non. Le message de Stripe reste dans son tableau de bord. */
export class PaiementRefuse extends Error {
  constructor() {
    super("Paiement refusé");
    this.name = "PaiementRefuse";
  }
}

export interface Passerelle {
  genre: "stripe" | "essai";
  /** Clé publique du navigateur. `null` : double local. */
  clePublique: string | null;

  creerClient(o: { cle: string; courriel: string; province: Province; codePostal: string | null }): Promise<string>;
  modifierClient(id: string, o: { courriel: string; province: Province; codePostal: string | null }): Promise<void>;
  lireClient(id: string): Promise<EtatClient>;

  sessionsOuvertes(client: string): Promise<SessionLue[]>;
  creerSession(o: { cle: string; client: string; offre: Offre; rythme: Rythme; promo: string | null; empreinte: string; retour: string }): Promise<SessionLue>;
  creerSessionCarte(o: { cle: string; client: string; but: "carte" | "regler"; empreinte: string; retour: string }): Promise<SessionLue>;
  /** La licence d'une école, payée en une fois. Le nombre et le prix viennent de la facture de la base. */
  creerSessionLicence(o: { cle: string; client: string; facture: string; eleves: number; prixEleve: number; nom: string; retour: string }): Promise<SessionLue>;
  /** Les paiements uniques réussis d'un client, avec ce qui en a été rendu. */
  paiementsDe(client: string): Promise<PaiementLu[]>;
  lireSession(id: string): Promise<SessionLue | null>;
  fermerSession(id: string): Promise<void>;
  /** Un code promo en cours, et ce qu'il retire de ce prix. */
  chercherPromo(code: string, cents: number): Promise<{ id: string; rabais: number } | null>;

  /** Pour les prochains paiements : l'abonnement et le client. Aucun débit. */
  poserCarte(client: string, abonnements: string[], moyen: string): Promise<void>;
  /** Paie une facture ouverte. Lance `PaiementRefuse`. */
  payerFacture(facture: string, moyen: string, cle: string): Promise<void>;
  apercuRythme(abonnement: string, offre: Offre, rythme: Rythme, date: Date): Promise<Apercu>;
  /** Tout ou rien : un refus laisse l'abonnement comme avant. Lance `PaiementRefuse`. */
  changerRythme(abonnement: string, offre: Offre, rythme: Rythme, date: Date, cle: string): Promise<void>;
  arreterEnFin(abonnement: string, raison: string | null): Promise<void>;
  reprendre(abonnement: string): Promise<void>;
  /** Arrêt immédiat, sans autre paiement. */
  annuler(abonnement: string): Promise<void>;
  annulerFacture(facture: string): Promise<void>;
  /** Rend de l'argent. `facture` : une facture de Stripe (`in_`) ou un paiement unique (`pi_`). `demande` retrouve un remboursement déjà fait, même après l'oubli de la clé par Stripe. */
  rembourser(o: { facture: string; cents: number; demande: string }): Promise<RemboursementLu>;

  /** Contrôle la signature sur le texte exact. `null` : refusé. */
  verifierMessage(texte: string, signature: string | null): MessageLu | null;
  lireMessage(id: string): Promise<MessageLu | null>;
  messagesDepuis(depuis: Date): Promise<MessageLu[]>;
  clientDeCharge(charge: string): Promise<{ client: string | null }>;
  /** Répond si le service est là. */
  verifier(): Promise<void>;
}

/** Les types de messages traités. À cocher tels quels dans Stripe. */
export const TYPES_MESSAGES = [
  "checkout.session.completed",
  "invoice.paid",
  "invoice.payment_failed",
  "invoice.payment_action_required",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "charge.refunded",
  "refund.updated",
  "refund.failed",
  "charge.dispute.created",
] as const;

let choisie: Promise<Passerelle | null> | undefined;
/** `null` en ligne sans clé : le paiement n'est pas ouvert, et l'écran le dit. */
export function passerelle(): Promise<Passerelle | null> {
  return (choisie ??= (async () => {
    if (reglages().STRIPE_SECRET_KEY) return (await import("./stripe")).passerelleStripe();
    if (modeLocal()) return (await import("./essai")).passerelleEssai();
    return null;
  })());
}
/** En ligne sans les clés de Stripe : l'abonnement n'est pas encore ouvert. Différent d'un arrêt décidé par l'équipe. */
export const sansStripe = async (): Promise<boolean> => (await passerelle()) === null;
export async function passerelleOuverte(): Promise<Passerelle> {
  const p = await passerelle();
  if (!p) throw new Error("Paiement non configuré");
  return p;
}
