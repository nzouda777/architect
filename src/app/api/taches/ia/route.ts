import { reprendre } from "@/server/ia/taches";
import { jouer, routeTache } from "@/server/taches/cadre";

export const maxDuration = 300;
/** Toutes les cinq minutes : reprend les demandes à l'IA restées en attente ou coupées. Chaque tâche se verrouille elle-même. */
export const GET = routeTache("ia", () => jouer("ia", "reprise", () => reprendre(), { rejouable: true }));
