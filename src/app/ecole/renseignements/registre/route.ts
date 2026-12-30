import { createTranslator } from "next-intl";
import { z } from "zod";
import { dateLongue } from "@/i18n/echeance";
import { messages } from "@/messages";
import { definirRoute } from "@/server/acces/cadre";
import { compterClasses, ecoleCourante, lireSynthese } from "@/server/ecole/lectures";
import { remettre } from "@/server/fichiers/remettre";
import { maintenant } from "@/server/horloge";
import { enCsv } from "@/server/securite/csv";

const t = createTranslator({ locale: "fr-CA", messages, namespace: "ecole.documents.registre" });

/** Le registre des accords, en nombres : aucun nom d'élève, de parent ou d'enseignant. Les mêmes chiffres que l'écran « Classes ». */
export const GET = definirRoute({
  nom: "ecole.registre",
  acces: { genre: "adulte", espace: "ecole" },
  entree: z.object({}),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui }) => {
    const ecole = await ecoleCourante(tx, qui);
    const s = await lireSynthese(tx, ecole.id);
    const classes = await compterClasses(tx, ecole.id);
    return remettre(
      enCsv([[t("date", { date: dateLongue(maintenant()) })], [t("classe"), t("eleves"), t("recus"), t("attente"), t("refus")], ...classes.map((c) => [c.nom, c.eleves, c.accords, "", ""]), [t("total"), s.eleves, s.recus, s.attente, s.refus]]),
      "registre-des-accords",
      "csv",
    );
  },
  journal: () => ({ action: "registre_exporte" }),
});
