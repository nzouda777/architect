import type { ComponentProps } from "react";
import type { AdmSupport as Ecran } from "@/ecrans/admin/AdmSupport/AdmSupport";
import { route } from "@/routes";
import { ADMINISTRATRICE } from "./Admin";

// Personnes et demandes inventées, reprises de la maquette.
export const AdmSupport: ComponentProps<typeof Ecran> = {
  utilisateur: ADMINISTRATRICE,
  ouvertes: 5,
  closes: false,
  demandes: [
    { id: "exemple-1", sujet: "Mon paiement est refusé", client: "Julie Bergeron, parent", etat: "urgent" },
    { id: "exemple-2", sujet: "Un élève a perdu sa carte", client: "Marc Tremblay, enseignant", etat: "nouveau" },
    { id: "exemple-3", sujet: "Export Word sans images", client: "Sophie Roy, enseignante", etat: "en_cours" },
  ],
  choisie: {
    id: "exemple-1",
    sujet: "Mon paiement est refusé",
    close: false,
    note: "carte refusée par la banque le 27 décembre. Aucun montant débité.",
    fiche: route("AdmFiche", { id: "exemple" }),
    messages: [{ id: "exemple", equipe: false, texte: "Bonjour, ma carte est bonne, mais le paiement ne passe pas.", quand: "Ce matin, 9 h 12" }],
  },
  exemple: { icone: "carteBancaire", reponse: "Bonjour Julie, votre banque a refusé la carte et rien n'a été débité. Vous pouvez en ajouter une autre ici, votre accès continue en attendant." },
};
