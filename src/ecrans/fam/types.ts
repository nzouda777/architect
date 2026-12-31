import type { Utilisateur } from "@/ui";

/** Ce que reçoit chaque écran de l'espace famille. `enfant` : celui dont le menu parle. */
export interface CadreFamille {
  utilisateur: Utilisateur;
  enfant?: { id: string; prenom: string };
}

/** Écran sans maquette : il n'est pas dans `src/routes.ts`, qui suit `reference/ecrans.json`. */
export const cheminTournois = (enfant: string): string => `/famille/enfants/${encodeURIComponent(enfant)}/tournois`;
