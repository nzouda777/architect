// États des maquettes du groupe « Enseignant : bibliothèque, planification, messages, compte ». Pour /ref seulement.
import type { BiblioVue } from "@/ecrans/prof-b/PrfBiblio/PrfBiblio";
import type { CompteVue } from "@/ecrans/prof-b/PrfCompte/PrfCompte";
import type { ExportVue } from "@/ecrans/prof-b/PrfExport/PrfExport";
import type { ExportOkVue } from "@/ecrans/prof-b/PrfExportOk/PrfExportOk";
import type { LimiteVue } from "@/ecrans/prof-b/PrfLimite/PrfLimite";
import type { MaterielVue } from "@/ecrans/prof-b/PrfMateriel/PrfMateriel";
import type { MessagesVue } from "@/ecrans/prof-b/PrfMessages/PrfMessages";
import type { PartageVue } from "@/ecrans/prof-b/PrfPartage/PrfPartage";
import type { PlanVue } from "@/ecrans/prof-b/PrfPlan/PrfPlan";
import type { Resultats } from "@/ecrans/prof-b/PrfRecherche/PrfRecherche";
import type { RessourceVue } from "@/ecrans/prof-b/Ressource/Ressource";
import type { StudioVue } from "@/ecrans/prof-b/Studio/Studio";
import { route } from "@/routes";

export { prof } from "./prof-a";
const classe = { id: "4e-a", nom: "4e A" };
const jeu = (id: string, titre: string, modele: BiblioVue["biblio"]["jeux"][number]["modele"], sujet: string, auteur: string) => ({ id, titre, modele, sujet, auteur });

export const PrfBiblio: BiblioVue = {
  filtre: { mots: "forêt", annee: "4", matiere: "" },
  biblio: {
    total: 6,
    jeux: [
      jeu("foret", "Les mots de la forêt", "mots", "Français, 4e année", "Julie B."),
      jeu("animaux", "Animaux d'ici : où vivent-ils ?", "tri", "Science, 4e année", "l'équipe Architect"),
      jeu("nf", "La Nouvelle-France", "frise", "Univers social, 4e année", "Marc T."),
      jeu("bingo", "Bingo des multiplications", "bingo", "Mathématique, 4e année", "l'équipe Architect"),
      jeu("mer", "Lire un texte sur la mer", "trous", "Français, 4e année", "Sophie R."),
      jeu("musee", "L'enquête du musée", "enquete", "Logique, en équipe", "l'équipe Architect"),
    ],
  },
};

export const PrfPartage: PartageVue = {
  jeux: [
    { id: "foret", titre: "Les mots de la forêt" },
    { id: "eau", titre: "Marché du tri : les états de l’eau" },
  ],
  signature: "Mélanie G.",
  depart: { jeu: "foret", but: "Réviser 12 mots de la forêt boréale avant la dictée.", droit: true, sansEleve: true },
};

export const PrfExport: ExportVue = {
  id: "foret",
  genre: "jeu",
  fiche: {
    titre: "Les mots de la forêt",
    modele: "mots",
    lignes: [
      { question: "Je perds mes aiguilles en automne.", reponse: "MELEZE" },
      { question: "Je porte un grand panache.", reponse: "ORIGNAL" },
      { question: "Je bâtis des barrages.", reponse: "CASTOR" },
      { question: "Je pousse sur les troncs, tout vert.", reponse: "MOUSSE" },
    ],
  },
};
export const PrfExportOk: ExportOkVue = { format: "docx", nom: "les-mots-de-la-foret.docx", pages: 3, cas: "tout", jeu: "foret", adresse: "#" };

export const PrfPlan: PlanVue = {
  classe,
  classes: [classe],
  date: "4 janvier",
  jours: [
    { iso: "2027-01-04", nom: "Lundi 4", cases: [{ id: "1", titre: "Fractions", detail: "Leçon", genre: "lecon" }, { id: "2", titre: "Tour de calcul", detail: "Défi ouvert", genre: "defi" }] },
    { iso: "2027-01-05", nom: "Mardi 5", cases: [{ id: "3", titre: "États de l’eau", detail: "Au tableau", genre: "tableau" }] },
    { iso: "2027-01-06", nom: "Mercredi 6", cases: [{ id: "4", titre: "Dictée", detail: "Hors plateforme", genre: "hors" }, { id: "5", titre: "Atelier des lettres", detail: "Défi", genre: "defi" }] },
    { iso: "2027-01-07", nom: "Jeudi 7", cases: [{ id: "6", titre: "Fractions", detail: "Groupe à renforcer", genre: "groupe" }] },
    { iso: "2027-01-08", nom: "Vendredi 8", cases: [{ id: "7", titre: "Bilan", detail: "À rendre 16 h", genre: "rendre" }] },
  ],
};

export const PrfMateriel: MaterielVue = { classe, classes: [classe], eleves: ["Félix R.", "Jacob M.", "Naomi K."], jeux: [{ id: "foret", titre: "Les mots de la forêt" }], plan: { date: PrfPlan.date, jours: PrfPlan.jours } };

const nadia = { cle: "1", nom: "Nadia Keïta", sigle: "NK", detail: "Mère de Naomi K.", nouveau: true };
const parents = [nadia, { cle: "2", nom: "Paul Bouchard", sigle: "PB", detail: "Père de Liam R.", nouveau: false }, { cle: "c1", nom: "Tous les parents de 4e A", sigle: "4A", detail: "28 familles", nouveau: false }];
export const PrfMessages: MessagesVue = {
  conversations: parents,
  contacts: parents,
  ouverte: {
    ...nadia,
    active: true,
    messages: [
      { id: "1", deMoi: false, texte: "Bonjour, Naomi a du mal avec les fractions à la maison. Avez-vous une idée ?", quand: "Hier, 18 h 40" },
      { id: "2", deMoi: true, texte: "Bonjour ! Coupez une pizza en huit et demandez-lui trois huitièmes. Je lui ai aussi donné un jeu.", quand: "Ce matin, 8 h 05" },
    ],
  },
};

export const PrfRecherche: Resultats = {
  mots: "fractions",
  total: 9,
  resultats: [
    { cle: "jeu", type: "jeux", titre: "Tour de calcul : fractions", detail: "Jeu, 4e année", href: route("PrfDefi"), geste: "donner" },
    { cle: "cours", type: "cours", titre: "Les fractions simples", detail: "Votre cours, ajouté le 10 déc.", href: route("CoursIA"), geste: "ouvrir" },
    { cle: "eleves", type: "eleves", titre: "6 élèves bloquent sur les fractions", detail: "4e A", href: route("Suivi"), geste: "voir" },
    { cle: "aide", type: "aide", titre: "Donner un défi à un petit groupe", detail: "Aide", href: route("SitArticle", { article: "jouer-sans-appareil" }), geste: "lire" },
  ],
};

export const PrfCompte: CompteVue = {
  nom: "Mme Gagnon",
  courriel: "melanie.gagnon@erables.ca",
  langue: "fr-CA",
  avis: { message: true, jeu_ia: true, resume_lundi: false },
  offre: { genre: "mois", montant: "10,34 $", date: "29 janvier 2027" },
  drive: true,
  canva: false,
  peutRelier: true,
  appareils: 2,
};
export const PrfLimite: LimiteVue = { jeux: 5, repart: "1er janvier", prix: "8,99 $", jeuxPro: 60 };

export const Studio: StudioVue = {
  classe,
  jeu: null,
  modele: "paires",
  titre: "Les métiers du chantier",
  lignes: [
    { mot: "maçon", indice: "Il monte les murs" },
    { mot: "plombier", indice: "Il pose les tuyaux" },
    { mot: "peintre", indice: "Il colore les murs" },
    { mot: "architecte", indice: "Il dessine les plans" },
    { mot: "menuisier", indice: "Il travaille le bois" },
  ],
};
export const Ressource: RessourceVue = {
  lecon: "arbre",
  titre: "Les parties de l'arbre",
  matiere: "sciences",
  annee: 4,
  minutes: 25,
  corrige: true,
  pages: [[{ genre: "consigne", texte: "Écris le nom de chaque partie sur les lignes." }, { genre: "arbre" }, { genre: "consigne", texte: "Entoure les mots qui parlent de l'arbre." }, { genre: "mots", texte: "racine pain feuille tronc lune branche" }], [], []],
  sequence: "Jeu « Trouver le mot », quiz de 10 questions, matériel : feuilles séchées et loupe.",
};
