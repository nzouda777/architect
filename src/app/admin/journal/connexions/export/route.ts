import { z } from "zod";
import { definirRoute } from "@/server/acces/cadre";
import { enCsv } from "@/server/securite/csv";
import { lireTentatives } from "@/server/securite/equipe";

const LIGNES = 10_000;
/** « Exporter » d'AdmSecurite : les dernières 24 heures, déjà masquées. */
export const GET = definirRoute({
  nom: "admin.exporterTentatives",
  acces: { genre: "equipe", roles: ["administration"] },
  entree: z.object({}),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx }) => {
    const l = await lireTentatives(tx, "toutes", LIGNES);
    const texte = enCsv([["Moment (UTC)", "Compte", "Espace", "Lieu", "Réseau", "Raison", "Résultat"], ...l.map((x) => [x.le.toISOString(), x.compte, x.espace, x.lieu, x.prefixe, x.raison, x.sorte])]);
    return new Response(texte, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="tentatives-de-connexion.csv"', "cache-control": "no-store" } });
  },
  journal: () => ({ action: "export_tentatives" }),
});
