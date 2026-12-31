import { z } from "zod";
import { definirRoute } from "@/server/acces/cadre";
import { remettre } from "@/server/fichiers/remettre";
import { exempleFacture } from "@/server/site/soumission";

/** Un modèle de facture, avec une école inventée. Aucune vraie facture n'est lue. */
export const GET = definirRoute({
  nom: "site.exempleFacture",
  acces: { genre: "public", raison: "Exemple de facture, sans donnée réelle" },
  entree: z.object({}),
  limite: { action: "ecriture", cles: ({ visite }) => ({ session: `exemple-${visite.reseau.cle}` }) },
  operation: async () => {
    const pdf = exempleFacture();
    return pdf ? remettre(pdf, "exemple-de-facture-architect", "pdf") : new Response(null, { status: 404 });
  },
});
