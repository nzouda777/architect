import { jouer, routeTache } from "@/server/taches/cadre";
import { mesurerJour } from "@/server/taches/mesures";

export const maxDuration = 60;
/** Chaque nuit : les chiffres de la veille, pour l'administration. Rejouée, elle remplace la même journée. */
export const GET = routeTache("mesures", () => jouer("mesures", "nuit", () => mesurerJour(new Date()), { rejouable: true }));
