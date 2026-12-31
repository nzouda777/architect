import type { DonneesBienvenue } from "@/ecrans/eleve/ElvBienvenue/ElvBienvenue";
import type { DonneesClasses } from "@/ecrans/eleve/ElvClasses/ElvClasses";
import type { DonneesDefi } from "@/ecrans/eleve/ElvDefi/ElvDefi";
import type { DonneesEquipe } from "@/ecrans/eleve/ElvEquipe/ElvEquipe";
import type { DonneesFinale } from "@/ecrans/eleve/ElvFinale/ElvFinale";
import type { DonneesHors } from "@/ecrans/eleve/ElvHors/ElvHors";
import type { DonneesTitre } from "@/ecrans/eleve/ElvTitre/ElvTitre";
import type { DonneesTournoi, LigneClassement } from "@/ecrans/eleve/ElvTournoi/ElvTournoi";
import type { DonneesLecon } from "@/ecrans/eleve/ElvLecon/ElvLecon";
import type { Nouvelle } from "@/ecrans/eleve/ElvMessages/ElvMessages";
import type { DonneesPause } from "@/ecrans/eleve/ElvPause/ElvPause";
import type { DonneesProfil } from "@/ecrans/eleve/ElvProfil/ElvProfil";
import type { Trouvailles } from "@/ecrans/eleve/ElvRecherche/ElvRecherche";
import type { DonneesRendu } from "@/ecrans/eleve/ElvRendu/ElvRendu";
import { dessiner } from "@/ecrans/eleve/avatar";
import { cheminJeu } from "@/ecrans/eleve/jeux";
import { route } from "@/routes";
import type { Reglages } from "@/ecrans/eleve/reglages";

// Les maquettes de l'espace élève, telles quelles. Personnes inventées.
const eleve = { prenom: "Naomi", niveau: 4, personnage: dessiner({ style: 1, casque: "blanc" }) };

export const ElvBienvenue: DonneesBienvenue = { prenom: "Naomi", avatar: { style: 1, casque: "blanc" }, pseudos: ["Renard-des-neiges", "Castor-malin", "Étoile-du-Nord"], pseudo: "Renard-des-neiges" };
export const ElvClasses: DonneesClasses = {
  eleve,
  defis: 2,
  taches: [
    { cle: "1", genre: "defi", id: "exemple", titre: "Trier les états de l'eau", detail: "Défi de Mme Gagnon, avant vendredi" },
    { cle: "2", genre: "lecon", id: "exemple", titre: "Les parties de l'arbre", detail: "Leçon, 5 minutes" },
    { cle: "3", genre: "travail", id: "exemple", titre: "Écrire sur la forêt", detail: "Rendu lundi. Mme Gagnon a répondu." },
  ],
  classes: [{ id: "exemple", nom: "4e A", detail: "Mme Gagnon, 28 élèves", equipe: "exemple" }],
};
const CLASSEMENT: LigneClassement[] = (
  [["Castor12", 290], ["Étoile7", 275], ["Érable", 260], ["Renard-des-neiges", 245], ["Comète", 230], ["Caribou", 215]] as const
).map(([pseudo, points], i) => ({ rang: i + 1, pseudo, points, moi: i === 3 }));
export const ElvTournoi: DonneesTournoi = {
  eleve,
  maquette: true,
  tournoi: { id: "exemple", nom: "Trouver le mot", annee: 4, classements: { semaine: CLASSEMENT, mois: CLASSEMENT, annee: CLASSEMENT }, ensemble: 0, jouer: cheminJeu("mots"), finale: { date: "31 décembre", vers: route("ElvFinale"), finaliste: false }, pseudo: "Renard-des-neiges", refuse: false, fini: false, autres: [] },
};
export const ElvFinale: DonneesFinale = { eleve, mois: "de décembre", nom: "Trouver le mot", annee: 4, depart: "Départ dans 02:15", finalistes: 10, presents: 8 };
export const ElvHors: Pick<DonneesHors, "eleve" | "jeux"> = {
  eleve,
  jeux: [
    { cle: "tri", titre: "Marché du tri", detail: "Le défi de ta classe", href: cheminJeu("tri") },
    { cle: "mots", titre: "Forêt des mots", detail: "Le jeu du jour", href: cheminJeu("mots") },
    { cle: "arbre", titre: "Les parties de l'arbre", detail: "Leçon", href: route("ElvLecon", { id: "exemple" }) },
  ],
};
export const ElvTitre: DonneesTitre = { eleve, titre: "Championne des mots !", mois: "janvier", bourse: true };
export const ElvEquipe: DonneesEquipe = {
  eleve,
  jeu: cheminJeu("enquete"),
  phrases: [["on-y-va", "On y va !"], ["bien-joue", "Bien joué !"], ["attends-moi", "Attends-moi"], ["idee", "J'ai une idée"]].map(([slug, texte]) => ({ slug: slug!, texte: texte! })),
  mots: ["Prête", "Prêt", "Prête", "Arrive bientôt"],
  depart: { membres: ["Naomi", "Samuel", "Aïcha", "Félix"].map((prenom, i) => ({ membre: String(i), prenom, moi: i === 0, la: i < 3, ouverts: [] })), dites: [] },
};
export const ElvDefi: DonneesDefi = {
  eleve,
  titre: "Trier les états de l'eau",
  de: "Mme Gagnon",
  classe: "4e A",
  quand: { jour: "Vendredi", heure: "16 h" },
  minutes: 10,
  essais: { reste: 3, total: 3 },
  resume: "La glace est solide. L'eau du robinet est liquide. La vapeur est un gaz.",
  consigne: null,
  resultat: null,
  ferme: false,
  ecrit: null,
  lecon: "exemple",
  jeu: cheminJeu("tri"),
};
export const ElvLecon: DonneesLecon = {
  eleve,
  id: "exemple",
  titre: "Les parties de l'arbre",
  pages: [
    [
      { sujet: "Les racines", texte: "boivent l'eau dans le sol." },
      { sujet: "Le tronc", texte: "porte l'arbre et fait monter l'eau." },
      { sujet: "Les feuilles", texte: "attrapent la lumière du soleil." },
    ],
    [{ sujet: "Les branches", texte: "portent les feuilles." }],
    [{ sujet: "L'écorce", texte: "protège le tronc." }],
  ],
  dessin: "arbre",
  lue: false,
  jouer: cheminJeu("mots"),
};
export const ElvRendu: DonneesRendu = {
  eleve,
  id: "exemple",
  titre: "Écrire sur la forêt",
  quand: "lundi",
  texte: "Dans la forêt boréale, il y a des sapins et des orignaux. En automne, le mélèze perd ses aiguilles.",
  de: "Mme Gagnon",
  reponse: { initiales: "MG", message: "Tu as bien trouvé le mélèze ! Ajoute maintenant un animal plus petit.", idees: "tres_bien", phrases: "bien" },
  ameliorable: true,
};
export const ElvProfil: DonneesProfil = {
  eleve,
  pseudo: "Renard-des-neiges",
  classe: "4e A",
  niveau: { suivant: 5, avance: 78, encore: 60 },
  notions: [
    { nom: "Vocabulaire", taux: 84 },
    { nom: "Calcul", taux: 71 },
    { nom: "Fractions", taux: 46 },
  ],
  entrainement: { notion: "fractions", jeu: cheminJeu("calcul") },
  badges: { "premiere-maison": true, "dix-lecons": true, "bon-coequipier": true, "champion-mots": true, "cinq-defis": false, "un-mois": false },
};
export const ElvRecherche: { eleve: typeof eleve; depart: Trouvailles } = {
  eleve,
  depart: {
    mot: "moins",
    compris: "soustraction",
    resultats: [
      { genre: "jeu", id: "1", titre: "Tour de calcul : les soustractions", jeu: cheminJeu("calcul") },
      { genre: "lecon", id: "exemple", titre: "Soustraire avec retenue", classe: "4e A" },
      { genre: "jeu", id: "2", titre: "Bingo des nombres", jeu: cheminJeu("bingo") },
    ],
  },
};
export const ElvMessages: { eleve: typeof eleve; nouvelles: Nouvelle[] } = {
  eleve,
  nouvelles: [
    { id: "1", genre: "defi", titre: "Un nouveau défi de Mme Gagnon", quand: "Aujourd'hui", lue: false },
    { id: "2", genre: "badge", titre: "Tu as gagné un badge : Bon coéquipier", quand: "Hier", lue: false },
    { id: "3", genre: "ligue", titre: "Tu es 4e de ta ligue", quand: "Dimanche", lue: false },
  ],
};
export const ElvReglages = { eleve };
/** L'état de départ de la maquette ElvReglages. */
export const reglagesMaquette: Reglages = { voix: true, lettres: false, contraste: false, calme: false, temps: false, sons: true, taille: "normale" };
export const ElvPause: DonneesPause = { decors: { erable: true, cloture: true, drapeau: false, chat: true, serre: false }, motif: { cle: "fini", minutes: 30, retour: "demain" } };
