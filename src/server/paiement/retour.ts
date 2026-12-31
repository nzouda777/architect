import "server-only";
import type { Offre } from "@/ecrans/pay/prix";
import { suivreSession, type EtatSession } from "./abonnement";
import { suivreLicence, type SuiteLicence } from "./ecoles";
import { finirSessionCarte, sessionDe, type FinCarte } from "./carte";

// Le retour de Stripe. L'adresse dit seulement quelle session relire : elle ne prouve rien et n'ouvre rien.
const FORME = /^cs_[A-Za-z0-9_]{1,110}$/;

export async function retourPaiement(userId: string, session: string | undefined, offre: Offre): Promise<EtatSession["etat"] | "sans"> {
  if (!session) return "sans";
  if (!FORME.test(session)) return "inconnue";
  try {
    return (await suivreSession(userId, session, offre)).etat;
  } catch (e) {
    // Stripe ne répond pas : l'écran attend, il ne dit jamais « échec » à quelqu'un qui a peut-être payé.
    console.error("Retour de paiement : relecture impossible", e instanceof Error ? e.name : "");
    return "attente";
  }
}
export async function retourLicence(ecole: string, session: string | undefined): Promise<SuiteLicence> {
  if (!session || !FORME.test(session)) return { etat: "inconnue" };
  try {
    return await suivreLicence(ecole, session);
  } catch (e) {
    console.error("Retour de paiement : relecture impossible", e instanceof Error ? e.name : "");
    return { etat: "attente" };
  }
}
/** `null` : aucune session de cette personne dans l'adresse. */
export async function retourCarte(userId: string, session: string | undefined): Promise<FinCarte | null> {
  if (!session || !FORME.test(session) || !(await sessionDe(userId, session))) return null;
  return finirSessionCarte(session);
}
