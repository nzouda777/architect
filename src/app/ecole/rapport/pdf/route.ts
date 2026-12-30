import { createTranslator } from "next-intl";
import { z } from "zod";
import { messages } from "@/messages";
import { definirRoute } from "@/server/acces/cadre";
import { lireRapportEcole } from "@/server/ecole/lectures";
import { ecrirePdf, type BlocPdf } from "@/server/fichiers/pdf";
import { remettre } from "@/server/fichiers/remettre";

const t = createTranslator({ locale: "fr-CA", messages, namespace: "ecole.EcoRapport" });

/** Les mêmes chiffres que l'écran, déjà regroupés par la base. */
export const GET = definirRoute({
  nom: "ecole.rapportPdf",
  acces: { genre: "adulte", espace: "ecole" },
  entree: z.object({}),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui }) => {
    const r = await lireRapportEcole(tx, qui);
    const blocs: BlocPdf[] = [
      { genre: "titre", texte: t("titre") },
      { genre: "gris", texte: t("texte", { saison: r.saison }) },
      ...r.niveaux.flatMap((n): BlocPdf[] => [{ genre: "sous", texte: n.nom }, ...n.notions.flatMap((x): BlocPdf[] => [{ genre: "ligne", nom: x.nom, valeur: `${x.taux} %` }, { genre: "barre", valeur: x.taux, ambre: x.taux < 60 }])]),
      ...(r.niveaux.length ? [] : [{ genre: "texte" as const, texte: t("vide") }]),
      { genre: "espace" },
      { genre: "gris", texte: t("regroupe") },
    ];
    return remettre(ecrirePdf({ titre: t("titre"), pied: `Architect, ${r.saison}`, blocs }), "rapport-par-niveau", "pdf");
  },
});
