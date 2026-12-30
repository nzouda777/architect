import { z } from "zod";
import { auth } from "@/server/acces/auth";
import { definirRoute } from "@/server/acces/cadre";
import { empreinteJeton } from "@/server/securite/empreintes";

/**
 * Seule porte web de Better Auth : le retour de Google et de Microsoft. Tout le reste passe par nos actions,
 * qui comptent les essais et tiennent le journal. Une autre adresse n'existe pas.
 */
export const GET = definirRoute({
  nom: "cpt.retourFournisseur",
  entretien: "Fin de l'entrée de l'équipe avec Google ou Microsoft",
  acces: { genre: "public", raison: "Retour OAuth, protégé par state et PKCE" },
  entree: z.object({ all: z.tuple([z.literal("callback"), z.enum(["google", "microsoft"])]), state: z.string().max(500).default("") }),
  limite: { action: "lien.ouverture", cles: ({ entree, visite }) => ({ jeton: empreinteJeton(entree.state), reseau: visite.reseau.cle }) },
  operation: async ({ demande }) => (demande ? auth().handler(demande) : new Response(null, { status: 404 })),
});
