import { sql } from "drizzle-orm";
import { z } from "zod";
import { avecSysteme } from "@/server/db";
import { definirRoute } from "@/server/acces/cadre";
import { effacerEcheances } from "@/server/fam/donnees";
import { mettreAJourListe } from "@/server/securite/liste-temporaire";

export const maxDuration = 60;
/** Chaque nuit : liens et sessions finis, journaux de plus de 90 jours, comptes d'élèves à effacer, listes d'import, liste des adresses temporaires. Vercel ajoute `CRON_SECRET`. */
export const GET = definirRoute({
  nom: "sys.nuit",
  acces: { genre: "public", raison: "Tâche planifiée, protégée par CRON_SECRET" },
  tache: true,
  entree: z.object({}),
  limite: { action: "ecriture", cles: () => ({ session: "tache-nuit" }) },
  operation: async () => {
    await avecSysteme("nettoyage de nuit", async (tx) => {
      await tx.execute(sql`select * from app.purger_acces()`);
      await tx.execute(sql`select * from app.purger_journaux()`);
    });
    const effaces = await effacerEcheances();
    return { liste: (await mettreAJourListe()).etat, ...effaces };
  },
});
