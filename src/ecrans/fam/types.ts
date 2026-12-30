import type { Utilisateur } from "@/ui";

/** Ce que reçoit chaque écran de l'espace famille. `enfant` : celui dont le menu parle. */
export interface CadreFamille {
  utilisateur: Utilisateur;
  enfant?: { id: string; prenom: string };
}
