import "server-only";
import { journaliser } from "@/server/securite/journal";
import { limiter } from "@/server/securite/limiter";
import { auth, fournisseursOuverts } from "./auth";
import { cheminInterne, type Espace } from "./chemins";
import { lireAdulte } from "./identite";
import { finirConnexion, refuserEssai, type Bloque, type LienOuvert } from "./liens";
import { navigateur, type Visite } from "./visite";

export type Fournisseur = "google" | "microsoft";
const HOTES: Record<Fournisseur, string> = { google: "https://accounts.google.com/", microsoft: "https://login.microsoftonline.com/" };

/** Début de Google ou Microsoft : `state` et PKCE viennent de Better Auth. L'adresse rendue est toujours celle du fournisseur. */
export async function commencerFournisseur(v: Visite, f: Fournisseur, voulu: Espace, suite: string | null): Promise<{ etat: "aller"; adresse: string } | { etat: "absent" } | Bloque> {
  if (!fournisseursOuverts()[f]) return { etat: "absent" };
  const l = await limiter("compte.inscription", { reseau: v.reseau.cle, appareil: `${f}:${navigateur(v)}` });
  if (!l.autorise) return refuserEssai(v, l, { espace: voulu });
  const { headers, response } = await auth().api.signInSocial({
    body: { provider: f, disableRedirect: true, callbackURL: "/connexion/suite", newUserCallbackURL: "/connexion/suite", errorCallbackURL: "/connexion/suite" },
    headers: v.entetes,
    returnHeaders: true,
  });
  if (!response.url?.startsWith(HOTES[f])) return { etat: "absent" };
  v.appliquer(headers);
  // La suite voyage dans un témoin, jamais dans l'adresse envoyée au fournisseur.
  v.poser("lien", JSON.stringify({ courriel: "", empreinte: "", voulu, inscription: null, suite: cheminInterne(suite) }));
  return { etat: "aller", adresse: response.url };
}

/** Page de retour : la session vient d'être ouverte par `/api/auth/callback/…`. */
export async function finirFournisseur(v: Visite, voulu: Espace | null, suite: string | null): Promise<LienOuvert | { etat: "aucune" }> {
  const s = await lireAdulte(v);
  if (s.etat !== "ouverte") return { etat: "aucune" };
  v.effacer("lien");
  const espaces = s.adulte.espaces.length === 0 && s.adulte.roles.length === 0 && voulu && voulu !== "ecole" ? [voulu] : [];
  return finirConnexion(v, { espaces, voulu, suite });
}

/** Messages clairs pour chaque refus du retour. */
export function raisonFournisseur(code: string | undefined): "refus" | "deja_un_compte" | "non_verifie" | "adresse" | "ferme" | "panne" {
  if (!code) return "panne";
  if (code === "access_denied") return "refus";
  if (code === "account_not_linked" || code === "account not linked" || code === "deja_un_compte") return "deja_un_compte";
  if (code === "courriel_non_verifie" || code === "email_not_verified" || code === "email_not_found") return "non_verifie";
  if (code.startsWith("courriel_")) return "adresse";
  if (code.startsWith("compte_")) return "ferme";
  return "panne";
}

export async function noterRefusFournisseur(v: Visite, raison: ReturnType<typeof raisonFournisseur>): Promise<void> {
  if (raison === "refus" || raison === "panne") return;
  await journaliser({ raison: raison === "ferme" ? "compte_suspendu" : raison === "adresse" ? "domaine_refuse" : "jeton_utilise", espace: "public", reseau: v.reseau, appareil: v.appareil, requete: v.requete });
}

