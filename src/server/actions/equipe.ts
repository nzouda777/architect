"use server";

import { z } from "zod";
import { definirAction } from "@/server/acces/cadre";
import { dire, monEquipe } from "@/server/jeux/equipes";

// Une phrase prête, envoyée à son équipe. L'action ne reçoit que la clé d'une phrase : aucun texte ne peut passer.

export const direPhrase = definirAction({
  nom: "equipe.dire",
  acces: { genre: "eleve" },
  ligne: { champ: "equipe", droit: (tx, id, qui) => monEquipe(tx, id, qui) },
  entree: z.strictObject({ equipe: z.uuid(), phrase: z.string().max(40) }),
  operation: async ({ tx, qui, entree }) => ({ etat: await dire(tx, qui, entree.equipe, entree.phrase) }),
});
