import { z } from "zod";
import { definirRoute } from "@/server/acces/cadre";
import { lireFacture } from "@/server/ecole/licences";
import { facturePdf } from "@/server/fichiers/facture-ecole";
import { remettre } from "@/server/fichiers/remettre";

export const GET = definirRoute({
  nom: "ecole.facturePdf",
  acces: { genre: "adulte", espace: "ecole" },
  entree: z.object({ numero: z.string().max(20) }),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui, entree }) => {
    const f = await lireFacture(tx, qui, entree.numero);
    return f ? remettre(facturePdf(f), `facture-${f.numero}`, "pdf") : new Response(null, { status: 404 });
  },
});
