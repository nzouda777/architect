import { createTranslator } from "next-intl";
import { z } from "zod";
import { messages } from "@/messages";
import { definirRoute } from "@/server/acces/cadre";
import { ecrirePdf, type BlocPdf } from "@/server/fichiers/pdf";
import { remettre } from "@/server/fichiers/remettre";
import { cadreEnfant, estMonEnfant, lireBilan } from "@/server/fam/lectures";

const t = createTranslator({ locale: "fr-CA", messages, namespace: "fam.FamBilan" });

/** « Télécharger en PDF ». Le document se fabrique à la demande, rien n'est gardé. */
export const GET = definirRoute({
  nom: "fam.bilanPdf",
  acces: { genre: "adulte", espace: "famille" },
  ligne: { champ: "id", droit: estMonEnfant },
  entree: z.object({ id: z.uuid() }),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui, entree }) => {
    const { enfant } = await cadreEnfant(tx, qui, entree.id);
    const b = await lireBilan(tx, enfant.id);
    if (!b) return new Response(null, { status: 404 });
    const avis = (cle: "bien" | "resiste"): BlocPdf[] => {
      const a = b[cle];
      return [{ genre: "sous", texte: t(cle) }, { genre: "texte", texte: a?.texte ?? t("bienVide") }, ...(a?.taux == null ? [] : [{ genre: "barre" as const, valeur: a.taux, ambre: cle === "resiste" }])];
    };
    const pdf = ecrirePdf({
      titre: t("titre", { prenom: enfant.prenom }),
      pied: t("pied"),
      blocs: [
        { genre: "titre", texte: t("titre", { prenom: enfant.prenom }) },
        { genre: "gris", texte: t("semaine", { date: b.semaine }) },
        ...avis("bien"),
        ...avis("resiste"),
        ...(b.activite ? ([{ genre: "sous", texte: t("ensemble") }, { genre: "texte", texte: b.activite }] as const) : []),
        { genre: "sous", texte: t("temps") },
        ...b.jours.map((j) => ({ genre: "ligne" as const, nom: t(`jours.${j.jour}`), valeur: String(j.minutes) })),
        { genre: "sous", texte: t("derniers") },
        ...(b.jeux.length ? b.jeux.map((j) => ({ genre: "ligne" as const, nom: j.titre, valeur: `${t("sur", { bonnes: j.bonnes, total: j.total })}, ${t(j.reussi ? "reussi" : "reprendre")}` })) : [{ genre: "texte" as const, texte: t("aucunJeu") }]),
      ],
    });
    return remettre(pdf, "bilan-architect", "pdf");
  },
});
