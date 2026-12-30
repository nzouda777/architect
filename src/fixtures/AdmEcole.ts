import type { DonneesEcole } from "@/ecrans/admin/AdmEcole/AdmEcole";
import type { PropsCadre } from "@/ecrans/admin/types";
import { ADMINISTRATRICE } from "./Admin";

export const AdmEcole: PropsCadre & DonneesEcole = {
  utilisateur: ADMINISTRATRICE,
  id: "exemple",
  nom: "École des Érables",
  resume: "Québec, licence de 340 élèves",
  enseignants: "16 sur 18",
  fin: { texte: "15 janv.", attention: true, finie: false },
  renouvellement: "1\u00a0954,58\u00a0$",
  suivi: [
    { id: "1", titre: "Soumission envoyée", detail: "29 décembre", etat: "fait" },
    { id: "2", titre: "Facture ARC-E-0148", detail: "À payer avant le 28 janvier", etat: "attente" },
    { id: "3", titre: "Évaluation de la vie privée", detail: "Signée en janvier 2026", etat: "fait" },
  ],
  peut: { facturer: true, prolonger: true, noter: true },
};
