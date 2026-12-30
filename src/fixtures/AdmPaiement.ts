import type { DonneesPaiement } from "@/ecrans/admin/AdmPaiement/AdmPaiement";
import type { PropsCadre } from "@/ecrans/admin/types";
import { ADMINISTRATRICE } from "./Admin";

export const AdmPaiement: PropsCadre & DonneesPaiement = {
  utilisateur: ADMINISTRATRICE,
  id: "exemple",
  client: "Nadia Keïta",
  resume: "8,04 $, 29 décembre 2026",
  total: "8,04\u00a0$",
  lignes: [
    { nom: "Offre", valeur: "Famille, par mois" },
    { nom: "Avant taxes", valeur: "6,99\u00a0$" },
    { nom: "TPS et TVQ, Québec", valeur: "1,05\u00a0$" },
    { nom: "Carte", valeur: "Finit par 4242" },
  ],
  statut: { texte: "Payé", ton: "reussite" },
  remboursements: [],
  messages: [
    { id: "3", heure: "20 h 31", type: "invoice.paid", effet: "Accès ouvert" },
    { id: "2", heure: "20 h 31", type: "payment_intent.succeeded", effet: "Reçu envoyé" },
    { id: "1", heure: "20 h 30", type: "customer.subscription.created", effet: "Abonnement créé" },
  ],
  remboursable: true,
};
