import { analyser } from "@/server/taches/analyses";
import { jouer, routeTache } from "@/server/taches/cadre";

export const maxDuration = 60;
/** Chaque nuit : la phrase « ce qui bloque » de chaque élève, et le point de la semaine dans sa courbe. Rejouée, elle recalcule la même chose. */
export const GET = routeTache("analyses", () => jouer("analyses", "nuit", () => analyser(new Date()), { rejouable: true }));
