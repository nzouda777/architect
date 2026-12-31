"use server";

import { z } from "zod";
import { ROLES_PAR_GESTE } from "@/ecrans/admin/roles";
import { lireMontant } from "@/ecrans/pay/montant";
import { route } from "@/routes";
import { dansTransaction, definirAction, versPage } from "@/server/acces/cadre";
import { existe } from "@/server/admin/commun";
import { noterVirement as noter, preparerVirement, type Virement } from "@/server/paiement/ecoles";
import { annoncerSansBloquer } from "@/server/paiement/courriels";
import { refuser, resteARendre, reserver, transmettre } from "@/server/paiement/remboursements";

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
    ensuite(async () => {
      await transmettre(r.id);
      await annoncerSansBloquer({ facture: entree.paiement });
    });
    return { ...versPage(route("AdmRembourse", { id: entree.paiement })), etat: "transmis" as const, cents, reste };
  },
  journal: ({ entree }, r) => (r.etat === "transmis" ? { action: "paiement_rembourse", motif: entree.motif, cible: { genre: "facture", id: entree.paiement }, avant: { reste_cents: r.reste }, apres: { rembourse_cents: r.cents, raison: entree.raison } } : null),
});

/** Dire non à une demande. Le motif reste au journal ; la réponse, écrite pour la personne, part par courriel et s'affiche sur sa page. */
export const refuserRemboursement = definirAction({
  nom: "admin.refuserRemboursement",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.rembourser, recente: true },
  ligne: { champ: "paiement", droit: existe.facture },
  entree: z.object({ paiement: z.uuid(), reponse: z.string().trim().min(10, "reponse").max(400, "reponse"), motif: z.string().trim().min(3, "motif").max(300, "motif") }),
  limite: { action: "compte.sensible", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui, entree, ensuite }) => {
    const r = await refuser(tx, qui, entree.paiement, entree.reponse);
    if (!r) return { etat: "absente" as const };
    ensuite(() => annoncerSansBloquer({ facture: entree.paiement }));
    return { etat: "refusee" as const, cents: r.cents };
  },
  journal: ({ entree }, r) => (r.etat === "refusee" ? { action: "remboursement_refuse", motif: entree.motif, cible: { genre: "facture", id: entree.paiement }, avant: { demande_cents: r.cents }, apres: { etat: "refuse" } } : null),
});

/**
 * Un virement reçu à la banque : le seul autre chemin qui ouvre une licence. Rôle, code récent, référence au journal.
 * Un paiement par carte déjà fait passe d'abord : la même facture ne se paie pas deux fois.
 */
const deLEquipe = { genre: "equipe", roles: ROLES_PAR_GESTE.noterVirement, recente: true } as const;
export const noterVirement = definirAction({
  nom: "admin.noterVirement",
  acces: deLEquipe,
  horsTransaction: true,
  ligne: { champ: "paiement", droit: existe.facture },
  entree: z.object({ paiement: z.uuid(), reference: z.string().trim().min(3, "reference").max(120, "reference") }),
  limite: { action: "compte.sensible", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ entree, ensuite }) => {
    await preparerVirement(entree.paiement);
    ensuite(() => annoncerSansBloquer({ facture: entree.paiement }));
    return dansTransaction<typeof deLEquipe, Virement>((tx) => noter(tx, entree.paiement));
  },
  journal: ({ entree }, r) => (r.etat === "recu" ? { action: "virement_recu", motif: entree.reference, cible: { genre: "facture", id: entree.paiement }, apres: { numero: r.numero, recu_cents: r.cents } } : null),
});
