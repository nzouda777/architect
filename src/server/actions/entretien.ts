"use server";

import { z } from "zod";
import { definirAction } from "@/server/acces/cadre";
import { enEntretien, oublierEntretien, poserEntretien } from "@/server/securite/drapeaux";

/**
 * Pose ou retire le mode entretien, pour AdmAnnonces. Administration seulement, avec un code entré depuis moins de dix minutes.
 * L'équipe garde toutes ses portes. En secours, sans l'application : `pnpm securite entretien non`.
 */
export const reglerEntretien = definirAction({
  nom: "equipe.reglerEntretien",
  acces: { genre: "equipe", roles: ["administration"], recente: true },
  entree: z.object({ actif: z.union([z.boolean(), z.enum(["oui", "non"]).transform((v) => v === "oui")]), motif: z.string().trim().max(300).optional() }),
  limite: { action: "compte.sensible", cles: ({ qui }) => ({ compte: qui.userId }) },
  ecrans: true,
  operation: async ({ tx, entree, ensuite }) => {
    const avant = await enEntretien();
    await poserEntretien(entree.actif, tx);
    // Une page ouverte pendant l'écriture a pu relire l'ancienne valeur.
    ensuite(async () => oublierEntretien());
    return { actif: entree.actif, avant };
  },
  journal: ({ entree }, r) => ({ action: entree.actif ? "entretien_commence" : "entretien_termine", motif: entree.motif || undefined, avant: { entretien: r.avant }, apres: { entretien: r.actif } }),
});
