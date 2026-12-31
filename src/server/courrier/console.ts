import "server-only";
import { masquerCourriel } from "@/server/securite/courriel";
import { modeLocal, reglages } from "@/server/securite/env";

// Tant que Resend n'a pas ses clés, un code ou un lien de connexion s'écrit dans la console du SERVEUR :
// le terminal de `pnpm dev`, ou les journaux de Vercel, que seul le propriétaire du projet lit. Jamais dans le navigateur.
// Un code seul n'ouvre rien : il faut aussi le mot de passe, dans le même navigateur. Il s'affiche donc pour tous, avec l'adresse masquée.
// Un lien seul ouvre le compte : en ligne, il ne s'affiche que pour les adresses inventées des comptes d'essai.

const sansService = () => !reglages().RESEND_API_KEY || !reglages().EMAIL_FROM;
const invente = (courriel: string) => courriel.endsWith("@exemple.ca");
export const consoleOuverte = (genre: "lien" | "codeConnexion", courriel: string): boolean => sansService() && (genre === "codeConnexion" || modeLocal() || invente(courriel));

/** Rend `false` si rien ne doit s'afficher. */
export function afficher(genre: "lien" | "codeConnexion", courriel: string, valeur: string): boolean {
  if (!consoleOuverte(genre, courriel)) return false;
  // Muet pendant les tests : ils lisent `.courriels`.
  if (process.env.VITEST) return true;
  const qui = invente(courriel) ? courriel : masquerCourriel(courriel);
  console.log(genre === "lien" ? `[CONNEXION] Lien pour ${qui}, 15 minutes : ${valeur}` : `[CONNEXION] Code pour ${qui}, 10 minutes : ${valeur}`);
  return true;
}
