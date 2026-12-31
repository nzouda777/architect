import "server-only";
import { createHash } from "node:crypto";
import { reglages } from "@/server/securite/env";
import { clientDe, clientsDe } from "./client";
import { PaiementRefuse, passerelleOuverte, type SessionLue } from "./passerelle";
import { synchroniser } from "./synchroniser";

/** Change toutes les dix minutes : deux clics donnent la même clé, un nouvel essai plus tard en donne une autre. */
export const tranche = () => String(Math.floor(Date.now() / 600_000));
export const cleCourte = (...parties: string[]) => createHash("sha256").update(JSON.stringify(parties)).digest("base64url").slice(0, 32);

/** `{CHECKOUT_SESSION_ID}` est rempli par Stripe. L'adresse de retour ne donne aucun droit : elle dit seulement quelle session relire. */
export const adresseRetour = (chemin: string) => `${reglages().APP_URL}${chemin}?session={CHECKOUT_SESSION_ID}`;

/** Une seule session ouverte par client. La même demande rend la même session ; une autre ferme l'ancienne. */
export async function sessionUnique(client: string, empreinte: string, creer: (cle: string) => Promise<SessionLue>): Promise<SessionLue> {
  const p = await passerelleOuverte();
  const ouvertes = await p.sessionsOuvertes(client);
  const meme = ouvertes.find((s) => s.empreinte === empreinte && s.secret);
  for (const s of ouvertes) if (s !== meme) await p.fermerSession(s.id);
  if (meme) return meme;
  // Deux onglets au même instant voient la même liste : même clé, donc même session.
  for (let n = 0; n < 8; n++) {
    const s = await creer(`session-${cleCourte(client, empreinte, tranche(), String(n))}`);
    if ((await p.lireSession(s.id))?.etat === "ouverte") return s;
  }
  throw new Error("Aucune session ouverte");
}

export async function preparerCarte(userId: string, but: "carte" | "regler", chemin: string): Promise<{ secret: string; session: string } | null> {
  const c = await clientDe(userId);
  if (!c?.stripeCustomerId) return null;
  const client = c.stripeCustomerId;
  const p = await passerelleOuverte();
  const s = await sessionUnique(client, `${but}|${chemin}`, (cle) => p.creerSessionCarte({ cle, client, but, empreinte: `${but}|${chemin}`, retour: adresseRetour(chemin) }));
  return { secret: s.secret!, session: s.id };
}

export type FinCarte = "enregistree" | "payee" | "refus" | "attente";
/**
 * Une carte enregistrée chez Stripe devient celle des prochains paiements, et règle la facture en retard si c'était le but.
 * Appelé par l'écran et par le message signé : le premier arrivé fait le travail, le second ne change rien.
 */
export async function finirSessionCarte(session: string): Promise<FinCarte> {
  const p = await passerelleOuverte();
  const s = await p.lireSession(session);
  if (!s || (s.but !== "carte" && s.but !== "regler") || s.etat !== "finie" || !s.moyen) return "attente";
  const lu = await p.lireClient(s.client);
  const vivants = lu.abonnements.filter((a) => a.etat === "actif" || a.etat === "echec");
  await p.poserCarte(s.client, vivants.map((a) => a.id), s.moyen);
  let fin: FinCarte = "enregistree";
  if (s.but === "regler") {
    try {
      for (const f of lu.factures.filter((x) => x.etat === "ouverte" && vivants.some((a) => a.id === x.abonnement))) await p.payerFacture(f.id, s.moyen, `regler-${cleCourte(f.id, s.moyen, session)}`);
      fin = "payee";
    } catch (e) {
      if (!(e instanceof PaiementRefuse)) throw e;
      fin = "refus";
    }
  }
  await synchroniser(s.client);
  return fin;
}
/** Une session qui est bien à cette personne, ou à l'école qu'elle dirige. */
export async function sessionDe(userId: string, session: string): Promise<SessionLue | null> {
  const clients = await clientsDe(userId);
  if (!clients.length) return null;
  const s = await (await passerelleOuverte()).lireSession(session);
  return s && clients.includes(s.client) ? s : null;
}
