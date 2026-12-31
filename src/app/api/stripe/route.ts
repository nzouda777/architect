import { z } from "zod";
import { definirRoute } from "@/server/acces/cadre";
import { noterMessage, traiterMessage } from "@/server/paiement/messages";
import { passerelle } from "@/server/paiement/passerelle";

export const maxDuration = 60;
/** Messages signés de Stripe. La signature se vérifie sur le corps brut, avant toute lecture. On répond, puis on travaille. */
export const POST = definirRoute({
  nom: "paiement.recevoirMessage",
  acces: { genre: "public", raison: "Message de Stripe, prouvé par sa signature" },
  signature: async (demande, texte) => Boolean((await passerelle())?.verifierMessage(texte, demande.headers.get("stripe-signature"))),
  entree: z.object({ texte: z.string() }),
  limite: { action: "ecriture", cles: ({ visite }) => ({ session: `stripe-${visite.reseau.cle}` }) },
  operation: async ({ entree, demande, ensuite }) => {
    const m = (await passerelle())!.verifierMessage(entree.texte, demande!.headers.get("stripe-signature"))!;
    const neuf = await noterMessage(m);
    if (neuf) ensuite(() => traiterMessage(m));
    return { recu: true };
  },
});
