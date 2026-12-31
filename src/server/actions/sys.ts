"use server";

import { z } from "zod";
import { apresFermeture, fermerCompte } from "@/server/acces/compte";
import { definirAction, versPage } from "@/server/acces/cadre";
import { arreterPourFermeture } from "@/server/paiement/abonnement";

/** Ferme le compte de la personne connectée, dans n'importe lequel de ses espaces. */
export const supprimerMonCompte = definirAction({
  nom: "sys.supprimerMonCompte",
  acces: { genre: "connecte" },
  entree: z.object({ mot: z.literal("SUPPRIMER") }),
  limite: { action: "compte.sensible", cles: ({ qui }) => ({ compte: qui.userId }) },
  ecrans: true,
  operation: async ({ tx, qui, visite, ensuite }) => {
    const fin = await fermerCompte(tx);
    if (!fin) return { etat: "equipe" as const };
    visite.effacer("adulte");
    visite.effacer("famille");
    visite.poser("ferme", String(fin.getTime()));
    ensuite(() => apresFermeture(visite, qui, fin));
    // Promis par l'écran : plus aucun paiement. En cas de panne, la tâche `paiements` recommence.
    ensuite(async () => void (await arreterPourFermeture(qui.userId)));
    return versPage("/compte/supprimer/confirme");
  },
  journal: ({ qui }, r) => (r && typeof r === "object" && "etat" in r ? null : { action: "compte_ferme", cible: { genre: "compte", id: qui.userId } }),
});
