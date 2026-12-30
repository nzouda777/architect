import { z } from "zod";
import { definirRoute } from "@/server/acces/cadre";
import { reconnaitreLignes } from "@/server/ecole/import";
import { enregistrerLecture } from "@/server/ecole/importer";
import { FICHIER_MAX, lireTableur } from "@/server/fichiers/tableur";

/** Lit le fichier, garde seulement les lignes utiles jusqu'à la confirmation, puis l'oublie. Aucun élève n'est créé ici. */
export const POST = definirRoute({
  nom: "ecole.lireFichier",
  acces: { genre: "adulte", espace: "ecole" },
  // Le fichier voyage en base64, un tiers plus long.
  tailleMax: Math.ceil((FICHIER_MAX * 4) / 3) + 2_000,
  entree: z.object({ nom: z.string().trim().min(1).max(120).transform((s) => s.replace(/[<>\p{C}]/gu, "")), contenu: z.base64().min(4) }),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui, entree }) => {
    const lu = lireTableur(Buffer.from(entree.contenu, "base64"));
    if (!lu.ok) return { etat: "refus" as const, raison: lu.raison };
    const lignes = reconnaitreLignes(lu.lignes);
    if (!lignes) return { etat: "refus" as const, raison: "colonnes" as const };
    if (!lignes.length) return { etat: "refus" as const, raison: "vide" as const };
    return { etat: "lu" as const, id: await enregistrerLecture(tx, qui, entree.nom, lignes) };
  },
});
