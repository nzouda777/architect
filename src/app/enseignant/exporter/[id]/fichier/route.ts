import { z } from "zod";
import { definirRoute } from "@/server/acces/cadre";
import { monExport, telecharger } from "@/server/prof-b/exports";

/** Le fichier d'un export, refait à la demande. Il n'est gardé nulle part. */
export const GET = definirRoute({
  nom: "prof.telechargerExport",
  acces: { genre: "adulte", espace: "enseignant" },
  ligne: { champ: "id", droit: monExport },
  entree: z.object({ id: z.uuid() }),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: ({ tx, entree }) => telecharger(tx, entree.id),
});
