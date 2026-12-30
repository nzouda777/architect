import { z } from "zod";
import { definirRoute } from "@/server/acces/cadre";
import { avancerDefis } from "@/server/prof-a/defis";

export const maxDuration = 60;
/** Ouvre les défis programmés, ferme ceux qui sont finis et rappelle la veille. Sans effet si on la rejoue. */
export const GET = definirRoute({
  nom: "prof.avancerDefis",
  acces: { genre: "public", raison: "Tâche planifiée, protégée par CRON_SECRET" },
  tache: true,
  entree: z.object({}),
  limite: { action: "ecriture", cles: () => ({ session: "tache-defis" }) },
  // L'heure vraie : une tâche ne suit jamais la date des maquettes.
  operation: () => avancerDefis(new Date()),
});
