import { createTranslator } from "next-intl";
import { z } from "zod";
import { messages } from "@/messages";
import { definirRoute } from "@/server/acces/cadre";
import { ecoleCourante } from "@/server/ecole/lectures";
import { ecrirePdf, type BlocPdf } from "@/server/fichiers/pdf";
import { remettre } from "@/server/fichiers/remettre";

const t = createTranslator({ locale: "fr-CA", messages, namespace: "ecole.documents.contrat" });

/** Projet : le texte dit lui-même qu'un juriste doit le valider. */
export const GET = definirRoute({
  nom: "ecole.contratPdf",
  acces: { genre: "adulte", espace: "ecole" },
  entree: z.object({}),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui }) => {
    const { name } = await ecoleCourante(tx, qui);
    const blocs: BlocPdf[] = [
      { genre: "titre", texte: t("titre") },
      { genre: "gris", texte: t("intro") },
      { genre: "texte", texte: t("entre", { nom: name }) },
      ...([1, 2, 3, 4] as const).flatMap((n): BlocPdf[] => [{ genre: "sous", texte: t(`s${n}`) }, { genre: "texte", texte: t(`t${n}`) }]),
      { genre: "sous", texte: t("s5") },
      { genre: "champ", nom: t("c1"), lignes: 2 },
      { genre: "champ", nom: t("c2"), lignes: 2 },
    ];
    return remettre(ecrirePdf({ titre: t("titre"), pied: messages.ecole.documents.pied, blocs }), "contrat-de-service", "pdf");
  },
});
