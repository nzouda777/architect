import { rattraper } from "@/server/paiement/rattrapage";
import { jouer, routeTache } from "@/server/taches/cadre";

export const maxDuration = 60;
/** Toutes les dix minutes : messages de Stripe perdus ou coupés, arrêts et remboursements restés à moitié. */
export const GET = routeTache("paiements", () => jouer("paiements", "dizaine", rattraper, { rejouable: true }));
