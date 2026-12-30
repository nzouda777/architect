import { z } from "zod";
import { definirRoute } from "@/server/acces/cadre";
import { etatCopie, rassemblerDonnees } from "@/server/fam/donnees";
import { estMonEnfant } from "@/server/fam/lectures";
import { remettre } from "@/server/fichiers/remettre";
import { ecrireXlsx } from "@/server/fichiers/tableur";

export const maxDuration = 60;
/** Copie des données d'un enfant : seulement pour le parent qui l'a demandée, pendant sept jours. Aucun lien ne suffit sans sa connexion. */
export const GET = definirRoute({
  nom: "fam.copieFichier",
  acces: { genre: "adulte", espace: "famille" },
  ligne: { champ: "id", droit: estMonEnfant },
  entree: z.object({ id: z.uuid() }),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui, entree }) => {
    if ((await etatCopie(tx, entree.id, qui.userId)).etat !== "prete") return new Response(null, { status: 404 });
    return remettre(ecrireXlsx(await rassemblerDonnees(tx, entree.id)), "copie-des-donnees-architect", "xlsx");
  },
  journal: ({ entree }) => ({ action: "copie_telechargee", cible: { genre: "eleve", id: entree.id } }),
});
