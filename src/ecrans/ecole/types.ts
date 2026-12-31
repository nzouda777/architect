import type { Utilisateur } from "@/ui";

/** Ce que reçoit chaque écran de l'espace école. */
export interface CadreEcole {
  utilisateur: Utilisateur;
}

export type StatutFacture = "ouverte" | "en_attente" | "payee" | "echec" | "remboursee" | "annulee" | "retard";
export const estAPayer = (s: StatutFacture): boolean => s === "ouverte" || s === "echec" || s === "retard";
export const TONS = { ouverte: "attente", en_attente: "attente", payee: "reussite", echec: "alerte", remboursee: "neutre", annulee: "neutre", retard: "alerte" } as const;
