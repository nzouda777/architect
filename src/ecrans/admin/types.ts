import type { EntreeAdministration, Utilisateur } from "@/ui";

/** Le cadre commun des écrans d'administration. */
export type PropsCadre = {
  utilisateur: Utilisateur;
  /** Entrées de menu permises au rôle. Absent : tout le menu, comme dans la maquette. */
  visibles?: readonly EntreeAdministration[];
};
