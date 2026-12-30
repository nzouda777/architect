import { jouer, routeTache } from "@/server/taches/cadre";
import { suivreLigues } from "@/server/taches/ligues";

export const maxDuration = 60;
/** Chaque heure : ouvrir et fermer les tournois, nommer les finalistes, remettre les titres validés. Rejouée, elle ne refait rien. */
export const GET = routeTache("ligues", () => jouer("ligues", "heure", () => suivreLigues(new Date()), { rejouable: true }));
