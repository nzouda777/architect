import { faireBilans } from "@/server/taches/bilans";
import { routeTache } from "@/server/taches/cadre";

export const maxDuration = 60;
/** Le dimanche soir, plusieurs passages : le premier écrit les bilans, les suivants envoient ce qui reste. Rejouée, elle n'écrit et n'envoie rien de plus. */
export const GET = routeTache("bilans", () => faireBilans(new Date()));
