import { controler } from "@/server/paiement/rattrapage";
import { jouer, routeTache } from "@/server/taches/cadre";

export const maxDuration = 300;
/** Chaque nuit : chaque abonné relu chez Stripe. */
export const GET = routeTache("ecarts", () => jouer("ecarts", "nuit", controler, { rejouable: true }));
