import "server-only";
import { createTranslator } from "next-intl";
import type { DonneesFacture } from "@/ecrans/ecole/EcoFacture/EcoFacture";
import { estAPayer } from "@/ecrans/ecole/types";
import { messages } from "@/messages";
import { ecrirePdf } from "./pdf";

const t = createTranslator({ locale: "fr-CA", messages, namespace: "ecole.EcoFacture" });

/** La facture d'une école en PDF. `exemple` : un modèle public, marqué comme tel. */
export function facturePdf(f: Omit<DonneesFacture, "pdf" | "maquette">, exemple = false): Buffer {
  const titre = exemple ? t("exemple.titre") : t("titre", { numero: f.numero });
  const etat = f.statut === "ouverte" && f.echeance ? t("avant", { date: f.echeance }) : f.statut === "payee" && f.payeeLe ? t("payee", { date: f.payeeLe }) : t(`statut.${f.statut}`);
  return ecrirePdf({
    titre,
    pied: `Architect, ${titre}`,
    blocs: [
      { genre: "titre", texte: titre },
      ...(exemple ? [{ genre: "texte" as const, texte: t("exemple.note") }] : []),
      { genre: "gris", texte: `${f.date}. ${etat}.` },
      { genre: "sous", texte: t("client") },
      { genre: "texte", texte: [f.client.nom, f.client.adresse, f.client.bon ? t("bon", { numero: f.client.bon }) : ""].filter(Boolean).join("\n") },
      { genre: "sous", texte: t("vendeur") },
      { genre: "texte", texte: [f.vendeur.nom, f.vendeur.adresse, f.vendeur.taxes].filter(Boolean).join("\n") },
      { genre: "espace" },
      { genre: "ligne", nom: f.ligne, valeur: f.sousTotal },
      ...f.taxes.map((x) => ({ genre: "ligne" as const, nom: x.nom, valeur: x.montant })),
      { genre: "ligne", nom: t("total"), valeur: f.total, fort: true },
      ...(estAPayer(f.statut) ? [{ genre: "espace" as const }, { genre: "texte" as const, texte: t("virement") }] : []),
    ],
  });
}
