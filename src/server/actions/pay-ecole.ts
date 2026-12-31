"use server";

import { z } from "zod";
import { definirAction, type QuiAdulte } from "@/server/acces/cadre";
import { avecAdulte } from "@/server/db";
import { ecoleCourante } from "@/server/ecole/lectures";
import { annoncerSansBloquer } from "@/server/paiement/courriels";
import { preparerLicence as preparer, suivreLicence as suivre } from "@/server/paiement/ecoles";

// La direction paie la licence de son école par carte. Aucun montant, aucune facture et aucune école ne viennent de la demande.

const direction = { genre: "adulte", espace: "ecole" } as const;
const monEcole = async (qui: QuiAdulte) => (await avecAdulte(qui, (tx) => ecoleCourante(tx, qui))).id;

/** Deux clics, ou deux personnes de la direction, partagent la même session : une seule carte est débitée. */
export const preparerLicence = definirAction({
  nom: "pay.preparerLicence",
  acces: direction,
  horsTransaction: true,
  entree: z.object({}),
  limite: { action: "compte.sensible", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ qui }) => preparer(await monEcole(qui)),
});

/** L'écran d'attente. Répond avec ce que la base ou Stripe sait, jamais avec ce que dit le navigateur. */
export const suivreLicence = definirAction({
  nom: "pay.suivreLicence",
  acces: direction,
  horsTransaction: true,
  entree: z.object({ session: z.string().max(120).regex(/^cs_[A-Za-z0-9_]+$/) }),
  operation: async ({ qui, entree, ensuite }) => {
    const ecole = await monEcole(qui);
    ensuite(() => annoncerSansBloquer({ ecole }));
    return suivre(ecole, entree.session);
  },
});
