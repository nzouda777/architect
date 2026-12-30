"use server";

import { z } from "zod";
import { ROLES } from "@/ecrans/admin/roles";
import { definirAction } from "@/server/acces/cadre";
import { chercherPartout, lireRangees, peutLister, VUES_LISTES } from "@/server/admin/listes";

/** La recherche passe par une action, jamais par l'adresse : on y tape des noms et des courriels. */
export const chercher = definirAction({
  nom: "admin.chercher",
  acces: { genre: "equipe", roles: ROLES },
  entree: z.object({ vue: z.enum(["home", ...VUES_LISTES]), q: z.string().trim().min(2).max(120) }),
  operation: async ({ tx, qui, entree }) => {
    if (entree.vue === "home") return { etat: "trouve" as const, rangees: await chercherPartout(tx, qui, entree.q), suite: false };
    if (!peutLister(qui, entree.vue)) return { etat: "ferme" as const };
    return { etat: "trouve" as const, ...(await lireRangees(tx, qui, entree.vue, entree.q)) };
  },
});
