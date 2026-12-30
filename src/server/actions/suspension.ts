"use server";

import { z } from "zod";
import { definirAction } from "@/server/acces/cadre";
import { autreCompte, changerSuspension } from "@/server/acces/suspension";

/**
 * Pour la fiche d'un compte (AdmUtilisateur). `etat` : « fait », « deja », « equipe » (retirer d'abord son rôle) ou « ferme » (compte en cours d'effacement).
 * La personne l'apprend quand elle demande un lien : un courriel lui dit d'écrire à l'équipe.
 */
export const suspendreCompte = definirAction({
  nom: "equipe.suspendreCompte",
  acces: { genre: "equipe", roles: ["administration"], recente: true },
  ligne: { champ: "compte", droit: autreCompte },
  entree: z.object({ compte: z.uuid(), suspendre: z.union([z.boolean(), z.enum(["oui", "non"]).transform((v) => v === "oui")]), motif: z.string().trim().min(3, "motif").max(300, "motif") }),
  limite: { action: "compte.sensible", cles: ({ qui }) => ({ compte: qui.userId }) },
  ecrans: true,
  operation: async ({ tx, entree }) => ({ etat: await changerSuspension(tx, entree.compte, entree.suspendre) }),
  journal: ({ entree }, r) =>
    r.etat === "fait" ? { action: entree.suspendre ? "compte_suspendu" : "compte_retabli", motif: entree.motif, cible: { genre: "compte", id: entree.compte }, avant: { suspendu: !entree.suspendre }, apres: { suspendu: entree.suspendre } } : null,
});
