// Le double de Stripe branché sur la vraie route : chaque message est signé, puis reçu par `POST /api/stripe`.
import { eq } from "drizzle-orm";
import { POST } from "@/app/api/stripe/route";
import { t, uuidV7 } from "@/server/db";
import { preparerAbonnement, type DemandeAbonnement } from "@/server/paiement/abonnement";
import { confirmerEssai, outils, type CarteEssai } from "@/server/paiement/essai";
import type { Proprietaire } from "./monde";
import { ORIGINE, Visiteur } from "./visiteur";

/** Comme Stripe : pas d'en-tête Origin, pas de session, le texte exact. */
export async function recevoir(texte: string, signature: string | null): Promise<number> {
  const h: Record<string, string> = { "content-type": "application/json", ...(signature ? { "stripe-signature": signature } : {}) };
  const d = new Request(`${ORIGINE}/api/stripe`, { method: "POST", headers: h, body: texte });
  return (await new Visiteur().lire(() => POST(d, { params: Promise.resolve({}) }))).status;
}
export const brancher = () => outils.livreur((texte, signature) => recevoir(texte, signature));
export const debrancher = () => outils.livreur(async () => undefined);

export const demande = (plus: Partial<DemandeAbonnement> = {}): DemandeAbonnement => ({ offre: "famille", rythme: "mois", courriel: "recu@exemple.ca", province: "QC", codePostal: "H2X 1Y4", code: "", ...plus });

export async function personne(p: Proprietaire, plus: Partial<typeof t.users.$inferInsert> = {}): Promise<string> {
  const id = uuidV7();
  await p.db.insert(t.users).values({ id, name: "Personne d'essai", email: `p.${id}@exemple.ca`, emailVerified: true, ...plus });
  return id;
}
/** Prépare et paie avec une carte d'essai, puis attend les messages. */
export async function abonner(userId: string, plus: Partial<DemandeAbonnement> = {}, carte: CarteEssai = "accepte") {
  const r = await preparerAbonnement(userId, demande(plus));
  if (r.etat !== "prete") throw new Error(`Session refusée : ${r.etat}`);
  const fin = confirmerEssai(r.secret, carte, true);
  await outils.attendre();
  return { ...r, fin };
}
export async function etat(p: Proprietaire, userId: string) {
  const [client] = await p.db.select().from(t.billingCustomers).where(eq(t.billingCustomers.userId, userId));
  if (!client) return { client: null, abonnements: [], factures: [] };
  return {
    client,
    abonnements: await p.db.select().from(t.subscriptions).where(eq(t.subscriptions.customerId, client.id)).orderBy(t.subscriptions.createdAt),
    factures: await p.db.select().from(t.invoices).where(eq(t.invoices.customerId, client.id)).orderBy(t.invoices.issuedAt, t.invoices.number),
  };
}
