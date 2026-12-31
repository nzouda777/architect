import { createTranslator } from "next-intl";
import { z } from "zod";
import { estAPayer } from "@/ecrans/ecole/types";
import { messages } from "@/messages";
import { definirRoute } from "@/server/acces/cadre";
import { lireFacture } from "@/server/ecole/licences";
import { ecrirePdf } from "@/server/fichiers/pdf";
import { remettre } from "@/server/fichiers/remettre";

const t = createTranslator({ locale: "fr-CA", messages, namespace: "ecole.EcoFacture" });

export const GET = definirRoute({
  nom: "ecole.facturePdf",
  acces: { genre: "adulte", espace: "ecole" },
  entree: z.object({ numero: z.string().max(20) }),
  limite: { action: "fichier", cles: ({ qui }) => ({ compte: qui.userId }) },
  operation: async ({ tx, qui, entree }) => {
    const f = await lireFacture(tx, qui, entree.numero);
    if (!f) return new Response(null, { status: 404 });
    const etat = f.statut === "ouverte" && f.echeance ? t("avant", { date: f.echeance }) : f.statut === "payee" && f.payeeLe ? t("payee", { date: f.payeeLe }) : t(`statut.${f.statut}`);
    const pdf = ecrirePdf({
      titre: t("titre", { numero: f.numero }),
      pied: `Architect, ${t("titre", { numero: f.numero })}`,
      blocs: [
        { genre: "titre", texte: t("titre", { numero: f.numero }) },
        { genre: "gris", texte: `${f.date}. ${etat}.` },
        { genre: "sous", texte: t("client") },
        { genre: "texte", texte: [f.client.nom, f.client.adresse, f.client.bon ? t("bon", { numero: f.client.bon }) : ""].filter(Boolean).join("\n") },
        { genre: "sous", texte: t("vendeur") },
        { genre: "texte", texte: `${t("raison")}\n${t("numeros")}` },
        { genre: "espace" },
        { genre: "ligne", nom: f.ligne, valeur: f.sousTotal },
        ...f.taxes.map((x) => ({ genre: "ligne" as const, nom: x.nom, valeur: x.montant })),
        { genre: "ligne", nom: t("total"), valeur: f.total, fort: true },
        ...(estAPayer(f.statut) ? [{ genre: "espace" as const }, { genre: "texte" as const, texte: t("virement") }] : []),
      ],
    });
    return remettre(pdf, `facture-${f.numero}`, "pdf");
  },
});
