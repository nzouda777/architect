import type { DepartDevis } from "@/ecrans/site/EcoDevis/Formulaire";
import type { DepartInscription } from "@/ecrans/site/Inscription/Etapes";
import type { Statut } from "@/ecrans/site/SitStatut/SitStatut";

// Valeurs des maquettes du site public, pour /ref seulement. L'adresse de la soumission est celle des photos : rien ne lui est jamais envoyé.

export const DEVIS: DepartDevis = { ecole: "École des Érables", province: "QC", nom: "Karim Haddad", courriel: "direction@erables.ca", eleves: "340", demo: true };
export const PROVINCES_DEVIS = ["QC", "ON", "NB", "AB"] as const;
export const DEVIS_ENVOYE = { courriel: "direction@erables.ca", demo: true, pdf: true };

export const INSCRIPTION: DepartInscription = { google: true, microsoft: true, lecon: "L'eau existe sous trois états : solide, liquide et gazeux." };

export const STATUT: Statut = {
  verifieLe: new Date("2026-12-29T20:30:00-05:00"),
  services: (["jeux", "ia", "connexion", "paiements", "exports"] as const).map((nom) => ({ nom, etat: "en_service" })),
  incidents: [{ titre: "Exports plus lents", debut: new Date("2026-12-12T10:00:00-05:00"), fin: new Date("2026-12-12T10:40:00-05:00") }],
};
export const QUESTION_AIDE = "accord des parents";
