import type { DonneesAccueil } from "@/ecrans/fam/FamAccueil/FamAccueil";
import type { DonneesBilan } from "@/ecrans/fam/FamBilan/FamBilan";
import type { DonneesCompte } from "@/ecrans/fam/FamCompte/FamCompte";
import type { DonneesCopie } from "@/ecrans/fam/FamCopie/FamCopie";
import type { DonneesAccord } from "@/ecrans/fam/FamDonnees/FamDonnees";
import type { DonneesEnfant } from "@/ecrans/fam/FamEnfant/FamEnfant";
import type { DonneesMessages } from "@/ecrans/fam/FamMessages/FamMessages";
import type { DonneesTemps } from "@/ecrans/fam/FamTemps/FamTemps";

// Les maquettes de l'espace famille, telles quelles. Personnes inventées.
const cadre = { utilisateur: { nom: "Nadia Keïta", initiales: "NK" }, enfant: { id: "exemple", prenom: "Naomi" } };

export const FamAccueil: DonneesAccueil = {
  ...cadre,
  prenom: "Nadia",
  semaine: {
    minutes: 110,
    prevues: 210,
    defis: { faits: 6, total: 7, aRendre: { nombre: 1, quand: "vendredi" } },
    notion: { nom: "Fractions", taux: 46 },
    activite: "Coupez une pizza ou une pomme en huit. Demandez à Naomi de vous donner trois huitièmes, puis la moitié.",
  },
  enfants: [
    { id: "exemple", prenom: "Naomi", annee: 4, personnage: { fond: "#FFC21A", peau: "#8A5230", cheveux: "#141B3D" } },
    { id: "exemple-2", prenom: "Isaac", annee: 3, personnage: { fond: "#8FC7F0", peau: "#8A5230", cheveux: "#5B2C13" } },
  ],
  message: { de: "Mme Gagnon", reponse: true, detail: "À propos des fractions, ce matin" },
};
export const FamBilan: DonneesBilan = {
  ...cadre,
  pdf: "/ref/FamBilan",
  bilan: {
    semaine: "21 décembre 2026",
    bien: { texte: "Le vocabulaire. Elle a retenu 10 mots sur 12.", taux: 84 },
    resiste: { texte: "Les fractions. Elle additionne le chiffre du bas.", taux: 46 },
    jours: [
      { jour: "1", minutes: 20 },
      { jour: "2", minutes: 25 },
      { jour: "3", minutes: 15 },
      { jour: "4", minutes: 30 },
      { jour: "5", minutes: 20 },
    ],
    jeux: [
      { id: "1", titre: "Forêt des mots", bonnes: 5, total: 5, reussi: true, detail: "Tous les mots trouvés" },
      { id: "2", titre: "Tour de calcul : fractions", bonnes: 6, total: 13, reussi: false },
    ],
  },
};
export const FamTemps: DonneesTemps = { ...cadre, reglages: { ecole: "30", fin: "60", avant: "07:00", apres: "19:30" } };
export const FamMessages: DonneesMessages = {
  ...cadre,
  conversations: [{ cle: "1", nom: "Mme Gagnon", initiales: "MG", classe: "4e A", prenom: "Naomi", nonLus: 0 }],
  ouverte: {
    cle: "1",
    fil: null,
    eleve: "exemple",
    classe: "exemple",
    enseignant: "exemple",
    active: true,
    messages: [
      { id: "1", deMoi: true, texte: "Bonjour, Naomi a du mal avec les fractions à la maison. Avez-vous une idée ?", quand: "Hier, 18 h 40" },
      { id: "2", deMoi: false, texte: "Bonjour ! Coupez une pizza en huit et demandez-lui trois huitièmes. Je lui ai aussi donné un jeu.", quand: "Ce matin, 8 h 05" },
    ],
  },
};
export const FamDonnees: DonneesAccord = {
  ...cadre,
  accords: { compte: true, tournois: false, partage: true },
  derniere: { donne: true, date: "15 décembre 2026", nom: "Nadia Keïta" },
  liens: { corriger: "/famille/enfants/nouveau", supprimer: "/compte/supprimer" },
};
export const FamCopie: DonneesCopie = { ...cadre, courriel: "nadia@exemple.ca", copie: { etat: "attente" } };
export const FamEnfant: DonneesEnfant = { ...cadre, annees: [3, 4, 5, 6], places: { prises: 1, total: 3 }, depart: { prenom: "Isaac" } };
export const FamCompte: DonneesCompte = { ...cadre, courriel: "nadia@exemple.ca", langue: "fr-CA", avis: { bilan: true, message: true, nouvelles: false }, enfants: [cadre.enfant] };
