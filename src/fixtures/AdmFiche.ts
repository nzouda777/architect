import type { DonneesFiche } from "@/ecrans/admin/AdmFiche/AdmFiche";
import type { PropsCadre } from "@/ecrans/admin/types";
import { ADMINISTRATRICE } from "./Admin";

export const AdmFiche: PropsCadre & DonneesFiche = {
  utilisateur: ADMINISTRATRICE,
  id: "exemple",
  nom: "Julie Bergeron",
  profil: "Parent, offre Famille",
  etat: "actif",
  alerte: "Paiement refusé le 27 décembre. Prochain essai le 1er janvier.",
  compte: [
    { nom: "Courriel", valeur: "julie.b@exemple.ca" },
    { nom: "Enfants", valeur: "1" },
    { nom: "Créé le", valeur: "3 octobre 2026" },
    { nom: "Dernière visite", valeur: "Hier" },
  ],
  actions: [
    { id: "1", titre: "Paiement refusé", detail: null, date: "27 déc." },
    { id: "2", titre: "Bilan ouvert", detail: null, date: "24 déc." },
    { id: "3", titre: "Temps de jeu modifié", detail: null, date: "20 déc." },
  ],
  paiement: "exemple",
  enfants: [],
  peut: { lien: true, suspendre: true },
};
