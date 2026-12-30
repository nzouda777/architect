import { createTranslator } from "next-intl";
import { z } from "zod";
import { messages } from "@/messages";
import { definirRoute } from "@/server/acces/cadre";
import { ecoleCourante } from "@/server/ecole/lectures";
import { ecrirePdf, type BlocPdf } from "@/server/fichiers/pdf";
import { remettre } from "@/server/fichiers/remettre";

const t = createTranslator({ locale: "fr-CA", messages, namespace: "ecole.documents.evaluation" });

/** Projet : le texte dit lui-même qu'un juriste doit le valider. */
export const GET = definirRoute({
  nom: "ecole.evaluationPdf",
  acces: { genre: "adulte", espace: "ecole" },
  entree: z.object({}),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui }) => {
    const { name } = await ecoleCourante(tx, qui);
    const blocs: BlocPdf[] = [
      { genre: "titre", texte: t("titre") },
      { genre: "gris", texte: t("intro") },
      { genre: "texte", texte: t("ecole", { nom: name }) },
      ...([1, 2, 3] as const).flatMap((n): BlocPdf[] => [{ genre: "sous", texte: t(`s${n}`) }, { genre: "texte", texte: t(`t${n}`) }]),
      { genre: "sous", texte: t("s4") },
      ...([["c1", 1], ["c2", 3], ["c3", 3], ["c4", 5], ["c5", 2]] as const).map(([c, lignes]): BlocPdf => ({ genre: "champ", nom: t(c), lignes })),
    ];
    return remettre(ecrirePdf({ titre: t("titre"), pied: messages.ecole.documents.pied, blocs }), "evaluation-vie-privee", "pdf");
  },
});
