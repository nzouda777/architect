import { jouer, routeTache } from "@/server/taches/cadre";
import { mesurerServices } from "@/server/taches/service";

export const maxDuration = 60;
/** Toutes les quinze minutes : l'état mesuré des services. Rejouée, elle remplace le relevé par un plus récent. */
export const GET = routeTache("service", () => jouer("service", "quart", () => mesurerServices(), { rejouable: true }));
