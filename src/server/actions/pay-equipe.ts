"use server";

import { z } from "zod";
import { ROLES_PAR_GESTE } from "@/ecrans/admin/roles";
import { lireMontant } from "@/ecrans/pay/montant";
import { route } from "@/routes";
import { definirAction, versPage } from "@/server/acces/cadre";
import { existe } from "@/server/admin/commun";
import { resteARendre, reserver, transmettre } from "@/server/paiement/remboursements";

/** Rendre de l'argent : rôle, code récent, motif, montant plafonné par la base, ligne au journal. Stripe n'est appelé qu'une fois la demande écrite. */
export const rembourser = definirAction({
  nom: "admin.rembourser",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.rembourser, recente: true },
  ligne: { champ: "paiement", droit: existe.facture },
  entree: z
    .object({ paiement: z.uuid(), part: z.enum(["tout", "partie"]), montant: z.string().max(20).default("").transform(lireMontant), vu: z.coerce.number().int().min(0), raison: z.enum(["change_avis", "double_paiement", "panne"]), motif: z.string().trim().min(3, "motif").max(300, "motif") })
    .refine((d) => d.part === "tout" || d.montant > 0, { path: ["montant"], message: "montant" }),
  limite: { action: "compte.sensible", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui, entree, ensuite }) => {
    const reste = await resteARendre(tx, entree.paiement);
    const cents = entree.part === "tout" ? reste : entree.montant;
    if (cents <= 0) return { etat: "trop" as const, reste };
    const r = await reserver(tx, qui, { facture: entree.paiement, cents, raison: entree.raison, motif: entree.motif, vu: entree.vu });
    if (r.etat !== "transmis") return r;
    ensuite(() => transmettre(r.id));
    return { ...versPage(route("AdmRembourse", { id: entree.paiement })), etat: "transmis" as const, cents, reste };
  },
  journal: ({ entree }, r) => (r.etat === "transmis" ? { action: "paiement_rembourse", motif: entree.motif, cible: { genre: "facture", id: entree.paiement }, avant: { reste_cents: r.reste }, apres: { rembourse_cents: r.cents, raison: entree.raison } } : null),
});
