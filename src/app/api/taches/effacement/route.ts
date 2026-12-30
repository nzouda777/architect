import { jouer, routeTache } from "@/server/taches/cadre";
import { effacer } from "@/server/taches/effacement";

export const maxDuration = 60;
/** Chaque nuit : comptes et élèves à effacer, douze mois sans activité, fichiers compris. Rejouée, elle ne trouve plus rien. */
export const GET = routeTache("effacement", () => jouer("effacement", "nuit", effacer, { rejouable: true }));
