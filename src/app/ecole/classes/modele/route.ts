import { createTranslator } from "next-intl";
import { z } from "zod";
import { messages } from "@/messages";
import { definirRoute } from "@/server/acces/cadre";
import { remettre } from "@/server/fichiers/remettre";
import { ecrireXlsx } from "@/server/fichiers/tableur";

const t = createTranslator({ locale: "fr-CA", messages, namespace: "ecole.documents.modele" });

/** Les quatre colonnes, sans ligne d'exemple : elle serait importée. */
export const GET = definirRoute({
  nom: "ecole.modele",
  acces: { genre: "adulte", espace: "ecole" },
  entree: z.object({}),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async () => remettre(ecrireXlsx([{ nom: t("feuille"), lignes: [[t("prenom"), t("initiale"), t("classe"), t("enseignant")]] }]), "modele-ecole", "xlsx"),
});
