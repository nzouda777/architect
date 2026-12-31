import { z } from "zod";
import { definirRoute } from "@/server/acces/cadre";
import { etatEquipe, monEquipe, signaler } from "@/server/jeux/equipes";

/** « Je suis là », et où en est l'équipe. `parti` : la page se ferme, les autres n'attendent plus. */
export const POST = definirRoute({
  nom: "equipe.presence",
  acces: { genre: "eleve" },
  ligne: { champ: "id", droit: (tx, id, qui) => monEquipe(tx, id, qui) },
  entree: z.object({ id: z.uuid(), parti: z.boolean().optional() }),
  // Un compteur à part : la présence ne mange pas les gestes du jeu.
  limite: { action: "ecriture", cles: ({ qui }) => ({ session: `equipe:${qui.eleveId}` }) },
  tailleMax: 1000,
  operation: async ({ tx, qui, entree }) => {
    await signaler(tx, qui, entree.id, !entree.parti);
    return entree.parti ? { membres: [], dites: [] } : etatEquipe(tx, entree.id);
  },
});
