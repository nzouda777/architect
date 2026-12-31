import { createTranslator } from "next-intl";
import { z } from "zod";
import { messages } from "@/messages";
import { definirRoute } from "@/server/acces/cadre";
import { ecrirePdf } from "@/server/fichiers/pdf";
import { remettre } from "@/server/fichiers/remettre";
import { lireRecu } from "@/server/paiement/recus";

const t = createTranslator({ locale: "fr-CA", messages, namespace: "pay.AboRecu" });

export const GET = definirRoute({
  nom: "pay.recuPdf",
  acces: { genre: "connecte" },
  entree: z.object({ numero: z.string().max(20) }),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui, entree }) => {
    const r = await lireRecu(tx, qui, entree.numero);
    if (!r) return new Response(null, { status: 404 });
    const titre = `${t("titre")} ${r.numero}`;
    const pdf = ecrirePdf({
      titre,
      pied: t("pied", { numero: r.numero }),
      blocs: [
        { genre: "titre", texte: titre },
        { genre: "gris", texte: `${t(r.rembourse ? "rembourse" : "paye")}. ${r.carte ? t("carte", { fin: r.carte, date: r.date }) : t("le", { date: r.date })}.` },
        { genre: "sous", texte: t("payePar") },
        { genre: "texte", texte: [r.client.nom, r.client.courriel, r.client.lieu].filter(Boolean).join("\n") },
        { genre: "sous", texte: t("venduPar") },
        { genre: "texte", texte: [r.vendeur.nom, r.vendeur.adresse, r.vendeur.taxes].join("\n") },
        { genre: "espace" },
        { genre: "ligne", nom: r.ligne, valeur: r.sousTotal },
        ...(r.credit ? [{ genre: "ligne" as const, nom: t("credit", { genre: r.credit.genre }), valeur: r.credit.montant }] : []),
        ...r.taxes.map((x) => ({ genre: "ligne" as const, nom: x.nom, valeur: x.montant })),
        { genre: "ligne", nom: t("total"), valeur: r.total, fort: true },
        ...(r.rendu ? [{ genre: "ligne" as const, nom: t("rendu"), valeur: r.rendu }] : []),
      ],
    });
    return remettre(pdf, `recu-${r.numero}`, "pdf");
  },
});
