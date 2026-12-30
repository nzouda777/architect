import type { DonneesAccueilEcole } from "@/ecrans/ecole/EcoAccueil/EcoAccueil";
import type { DonneesClasses } from "@/ecrans/ecole/EcoClasses/EcoClasses";
import type { DonneesCompteEcole } from "@/ecrans/ecole/EcoCompte/EcoCompte";
import type { DonneesVie } from "@/ecrans/ecole/EcoDonnees/EcoDonnees";
import type { DonneesEnseignants } from "@/ecrans/ecole/EcoEnseignants/EcoEnseignants";
import type { DonneesFacture } from "@/ecrans/ecole/EcoFacture/EcoFacture";
import type { DonneesImport } from "@/ecrans/ecole/EcoImport/EcoImport";
import type { DonneesInviter } from "@/ecrans/ecole/EcoInviter/EcoInviter";
import type { DonneesLicence } from "@/ecrans/ecole/EcoLicence/EcoLicence";
import type { DonneesRapport } from "@/ecrans/ecole/EcoRapport/EcoRapport";

// Les maquettes de l'espace école, telles quelles. Personnes et école inventées.
const cadre = { utilisateur: { nom: "Karim Haddad", initiales: "KH", detail: "Directeur" } };

export const EcoAccueil: DonneesAccueilEcole = {
  ...cadre,
  ecole: "École des Érables",
  eleves: 340,
  licence: { fin: "15 janvier 2027", jours: 17, alerte: true },
  enseignants: { actifs: 16, total: 18 },
  accords: 312,
  minutes: 41,
  notions: [
    { nom: "Fractions, 4e et 5e", taux: 52 },
    { nom: "Accord du verbe, 4e", taux: 58 },
    { nom: "Vocabulaire, 3e", taux: 79 },
  ],
  invites: 2,
  manquent: 28,
};
export const EcoEnseignants: DonneesEnseignants = {
  ...cadre,
  places: 18,
  lignes: [
    { id: "1", nom: "Mélanie Gagnon", classes: "4e A", visite: "Aujourd'hui", statut: "actif", genre: "f", invitation: null },
    { id: "2", nom: "Marc Tremblay", classes: "5e B", visite: "Hier", statut: "actif", genre: "m", invitation: null },
    { id: "3", nom: "Sophie Roy", classes: "4e B", visite: "Jamais", statut: "invite", genre: "f", invitation: "exemple" },
  ],
};
export const EcoInviter: DonneesInviter = { ...cadre, courriels: "sophie.roy@erables.ca\nluc.pelletier@erables.ca" };
export const EcoClasses: DonneesClasses = {
  ...cadre,
  nombre: 14,
  classes: [
    { id: "1", nom: "4e A", enseignant: "Mélanie Gagnon", eleves: 28, accords: 25 },
    { id: "2", nom: "4e B", enseignant: "Sophie Roy", eleves: 26, accords: 26 },
    { id: "3", nom: "5e B", enseignant: "Marc Tremblay", eleves: 27, accords: 24 },
  ],
  enCours: null,
};
export const EcoImport: DonneesImport = {
  ...cadre,
  id: "exemple",
  fichier: "classes-2027.xlsx",
  ouvert: true,
  pretes: 336,
  aCorriger: 4,
  lignes: [
    { numero: 42, probleme: "classe_inconnue", montre: "4A", depart: "4e A" },
    { numero: 118, probleme: "doublon", montre: "Emma P.", depart: "Emma Pe." },
  ],
  autres: 0,
  classes: ["4e A", "4e B"],
  enseignants: [],
};
const NIVEAUX = [3, 4, 5, 6];
export const EcoRapport: DonneesRapport = {
  ...cadre,
  saison: "Automne 2026",
  depart: "4",
  pdf: "/ref/EcoRapport",
  niveaux: NIVEAUX.map((n) => ({
    cle: String(n),
    nom: `${n}e année`,
    notions: [
      { nom: "Vocabulaire", taux: 81 },
      { nom: "Lecture", taux: 74 },
      { nom: "Calcul", taux: 72 },
      { nom: "Accord du verbe", taux: 58 },
      { nom: "Fractions", taux: 52 },
    ],
  })),
};
export const EcoLicence: DonneesLicence = { ...cadre, province: "QC", eleves: 340, licence: { fin: "15 janvier 2027", etat: "bientot" }, factures: [{ numero: "ARC-E-0112", date: "15 janvier 2026", statut: "payee" }] };
export const EcoDonnees: DonneesVie = { ...cadre, recus: 312, attente: 21, sansDemande: 0, refus: 7, relances: 21, maquette: true, liens: { evaluation: "/ref/EcoDonnees", contrat: "/ref/EcoDonnees", registre: "/ref/EcoDonnees" } };
export const EcoCompte: DonneesCompteEcole = { ...cadre, ecole: { nom: "École des Érables", adresse: "120, rue des Érables, Québec", courriel: "direction@erables.ca", annee: "aout_juin" } };
export const EcoFacture: DonneesFacture = {
  numero: "ARC-E-0148",
  date: "Exemple, 29 décembre 2026",
  statut: "ouverte",
  echeance: "28 janvier 2027",
  payeeLe: null,
  client: { nom: "École des Érables", adresse: "120, rue des Érables, Québec", bon: "[NUMÉRO]" },
  ligne: "Licence école, 340 élèves à 5 $",
  sousTotal: "1 700,00 $",
  taxes: [
    { nom: "TPS (5 %)", montant: "85,00 $" },
    { nom: "TVQ (9,975 %)", montant: "169,58 $" },
  ],
  total: "1 954,58 $",
  pdf: "/ref/EcoFacture",
  maquette: true,
};
