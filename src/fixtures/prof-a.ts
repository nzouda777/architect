// États des maquettes du groupe « Enseignant : classes, défis, suivi ». Pour /ref seulement.
import type { Accueil } from "@/ecrans/prof-a/PrfAccueil/PrfAccueil";
import type { Accords } from "@/ecrans/prof-a/PrfEleves/PrfEleves";
import type { CartesVue } from "@/ecrans/prof-a/PrfCartes/PrfCartes";
import type { ClasseVue } from "@/ecrans/prof-a/Classe/Classe";
import type { Defis } from "@/ecrans/prof-a/PrfDefis/PrfDefis";
import type { DefiVue } from "@/ecrans/prof-a/PrfDefi/PrfDefi";
import type { DefiDonne } from "@/ecrans/prof-a/PrfDefiOk/PrfDefiOk";
import type { EleveSuivi, SuiviVue } from "@/ecrans/prof-a/Suivi/Suivi";
import type { Fiche } from "@/ecrans/prof-a/PrfFiche/PrfFiche";
import type { Resultats } from "@/ecrans/prof-a/PrfResultats/PrfResultats";
import type { Tableau } from "@/ecrans/prof-a/PrfDirect/PrfDirect";
import type { TournoiVue } from "@/ecrans/prof-a/PrfTournoi/PrfTournoi";
import type { Travail } from "@/ecrans/prof-a/PrfCorrection/PrfCorrection";
import type { Notion, Prof } from "@/ecrans/prof-a/commun";

export const prof: Prof = { utilisateur: { nom: "Mélanie Gagnon", initiales: "MG" }, classe: "4e-a" };
const classe = { id: "4e-a", nom: "4e A" };
const N = {
  vocabulaire: { slug: "vocabulaire", nom: "Vocabulaire" },
  phrases: { slug: "phrases", nom: "Phrases" },
  calcul: { slug: "calcul", nom: "Calcul" },
  fractions: { slug: "fractions", nom: "Fractions" },
  sciences: { slug: "sciences", nom: "Sciences" },
} satisfies Record<string, Notion>;

export const PrfAccueil: Accueil = {
  prenom: "Mélanie",
  date: "Mardi 29 décembre 2026",
  aVoir: {
    blocage: { eleves: 6, notion: N.fractions, classe },
    textes: { nombre: 12, titre: "Écrire sur la forêt", premier: "naomi" },
    jeuxIA: { nombre: 2, cours: "la forêt boréale" },
    accords: { nombre: 3, classe: classe.id },
  },
  defis: [
    { id: "eau", titre: "Trier les états de l'eau", classe: "4e A", faits: 19, total: 28 },
    { id: "mots", titre: "Les mots de la forêt", classe: "4e A", faits: 25, total: 28 },
  ],
  classes: [
    { ...classe, eleves: 28 },
    { id: "soutien", nom: "Soutien lecture", eleves: 6 },
  ],
  tableau: "quiz",
};
export const PrfOrganiser = { aVoir: true, defis: true, classes: true, planification: false, nouveautes: false };
export const PrfNouvelle = { nom: "4e B", annee: "4" } as const;

export const Classe: ClasseVue = {
  ...classe,
  eleves: 28,
  code: "FORET-28",
  blocage: { eleves: 6, notion: N.fractions, jeuPret: true },
  liens: 3,
  sequences: [
    {
      titre: "La forêt",
      lignes: [
        { id: "l1", genre: "lecon", numero: 1, titre: "Les parties de l'arbre", lues: 28, visible: null, etat: { cle: "terminee" } },
        { id: "d1", genre: "defi", titre: "trouver le mot", faits: 19, total: 28, ouvre: null, etat: { quand: "Vendredi" } },
        { id: "l2", genre: "lecon", numero: 2, titre: "Les animaux", lues: 0, visible: "lundi matin", etat: { cle: "programmee" } },
        { id: "e1", genre: "evaluation", titre: "Évaluation de fin de séquence", detail: "10 questions, 20 minutes", etat: { cle: "brouillon" } },
      ],
    },
  ],
  tableau: [
    { id: "aicha", nom: "Aïcha B.", defi: { points: 40, total: 50 }, quiz: { points: 9, total: 10, faible: false }, suite: { cle: "niveauSuivant" } },
    { id: "felix", nom: "Félix G.", defi: { points: 30, total: 50 }, quiz: { points: 4, total: 10, faible: true }, suite: { groupe: "fractions" } },
    { id: "liam", nom: "Liam R.", defi: null, quiz: { points: 6, total: 10, faible: false }, suite: { cle: "rappelEnvoye" } },
    { id: "maya", nom: "Maya T.", defi: { points: 50, total: 50 }, quiz: { points: 8, total: 10, faible: false }, suite: { cle: "niveauSuivant" } },
    { id: "jacob", nom: "Jacob L.", defi: { points: 20, total: 50 }, quiz: { points: 3, total: 10, faible: true }, suite: { groupe: "fractions" } },
    { id: "naomi", nom: "Naomi K.", defi: null, quiz: { points: 7, total: 10, faible: false }, suite: { cle: "continuer" } },
  ],
};

const accords: Accords = {
  recus: 25,
  total: 28,
  relancables: 2,
  lignes: [
    { id: "jacob", nom: "Jacob L.", prenom: "Jacob", etat: "enAttente", detail: { cle: "envoyeeLe", date: "15 déc." } },
    { id: "emma", nom: "Emma P.", prenom: "Emma", etat: "enAttente", detail: { cle: "envoyeeLe", date: "15 déc." } },
    { id: "noah", nom: "Noah D.", prenom: "Noah", etat: "papier", detail: { cle: "refusRecu" } },
  ],
};
export const PrfEleves = { classe: { ...classe, mixte: false }, accords, liste: "Aïcha B.\nFélix G.\nLiam R.\nMaya T." };

// Cases noires des faux codes de la maquette : colonne puis ligne, en base 16. Ils ne mènent nulle part.
const CODES = [
  "06 14 36 41 44 47 4a 60 63 66 69 74 77 7a 96 99 a4 a7 aa",
  "04 16 34 40 43 46 49 61 64 67 6a 76 79 94 97 9a a6 a9",
  "05 15 24 25 26 35 42 45 48 50 51 52 53 54 55 56 57 58 59 5a 62 65 68 75 78 84 85 86 87 88 89 8a 95 98 a5 a8",
  "06 14 36 41 44 47 4a 60 63 66 69 74 77 7a 96 99 a4 a7 aa",
  "04 16 34 40 43 46 49 61 64 67 6a 76 79 94 97 9a a6 a9",
  "05 15 24 25 26 35 42 45 48 50 51 52 53 54 55 56 57 58 59 5a 62 65 68 75 78 84 85 86 87 88 89 8a 95 98 a5 a8",
] as const;
const NOMS = ["Aïcha B.", "Félix G.", "Jacob L.", "Liam R.", "Maya T.", "Naomi K."];
const cases = (s: string) => s.split(" ").map((c) => [parseInt(c[0]!, 16), parseInt(c[1]!, 16)] as const);
export const PrfCartes: CartesVue = { classe, code: "FORET-28", nombre: 28, dejaImprimees: 0, sansAccord: 0, cartes: NOMS.map((nom, i) => ({ id: nom, nom, exemple: cases(CODES[i]!) })) };

export const PrfFiche: Fiche = {
  id: "naomi",
  nom: "Naomi K.",
  classe,
  semaine: "21 décembre",
  minutes: 130,
  defis: { faits: 6, total: 7, retard: 1 },
  progres: { notion: N.vocabulaire, ecart: 12, depuis: "novembre" },
  notions: [
    { notion: N.vocabulaire, score: 84 },
    { notion: N.calcul, score: 71 },
    { notion: N.fractions, score: 46 },
  ],
  erreur: { texte: "elle additionne les dénominateurs", exemple: "1/4 + 2/4 = 3/8" },
  aTravailler: N.fractions,
  note: "À asseoir près du tableau.",
  genre: "f",
  partage: true,
};

export const PrfDefis: Defis = {
  enCours: [
    { id: "eau", titre: "Trier les états de l'eau", classe: "4e A", rendre: "Vendredi, 16 h", faits: 19, total: 28, travail: null },
    { id: "mots", titre: "Les mots de la forêt", classe: "4e A", rendre: "Mercredi, 16 h", faits: 25, total: 28, travail: null },
  ],
  programmes: [{ id: "janvier", titre: "Tour de calcul : fractions", classe: "4e A", ouvre: "4 janvier", rendre: "8 janvier" }],
  termines: [
    { id: "frise", titre: "Frise de la Nouvelle-France", classe: "4e A", fini: "18 déc.", moyenne: 78, travail: null },
    { id: "bingo", titre: "Bingo des nombres", classe: "4e A", fini: "11 déc.", moyenne: 81, travail: null },
  ],
  tournois: [],
};
export const EtatEnreg = { defis: [{ id: "eau", titre: "Trier les états de l'eau", classe: "4e A", rendre: "Vendredi, 16 h" }], supprime: "Les mots de la forêt" };

export const PrfDefi: DefiVue = {
  classes: [classe],
  classe: { ...classe, nombre: 28, eleves: Classe.tableau.map(({ id, nom }) => ({ id, nom })) },
  groupes: [{ id: "renforcer", nom: "À renforcer", nombre: 6 }],
  lecons: [{ id: "eau", titre: "Les états de l'eau" }],
  jeux: [
    { id: "tri", nom: "Marché du tri : les états de l’eau", titre: "Trier les états de l'eau", minutes: 10 },
    { id: "mots", nom: "Forêt des mots : la forêt boréale", titre: "Les mots de la forêt", minutes: 10 },
    { id: "calcul", nom: "Tour de calcul : fractions", titre: "Tour de calcul : fractions", minutes: 10 },
  ],
  depart: { jeu: "tri", pour: "classe", groupe: "renforcer", eleves: [], ouvre: "4 janvier 2027", rendre: "8 janvier 2027, 16 h", troisEssais: true, lecon: "eau", rappel: true },
  maintenant: "2026-12-30T04:00:00.000Z",
};
export const PrfDefiOk: DefiDonne = { id: "eau", jeu: "tri", titre: "Trier les états de l'eau", eleves: 28, ouvre: "4 janvier", rendre: "vendredi 8 janvier, 16 h" };

const question = { id: "q3", texte: "Quel arbre perd ses aiguilles en automne ?", choix: ["Le sapin", "Le mélèze", "L'épinette", "Le pin"], reponse: "le mélèze", explication: "Ses aiguilles deviennent dorées, puis tombent. Les autres conifères les gardent." };
export const PrfDirect: Tableau = { id: "quiz", jeu: "quiz", defi: null, position: 2, estimations: {}, questions: Array.from({ length: 10 }, (_, i) => (i === 2 ? question : { ...question, id: `q${i + 1}` })) };

export const PrfResultats: Resultats = {
  id: "eau",
  titre: "Trier les états de l'eau",
  classe,
  faits: 19,
  total: 28,
  moyenne: 76,
  minutes: 8,
  sousMoitie: 7,
  questions: [
    { id: "buee", texte: "Où va la buée ?", juste: 42, detail: { cle: "ontMis", n: 11, reponse: "liquide" } },
    { id: "neige", texte: "Où va la neige ?", juste: 68, detail: { cle: "ontHesite", n: 6 } },
    { id: "jus", texte: "Où va le jus ?", juste: 95, detail: { cle: "bienCompris" } },
  ],
  idee: "montrer une bouilloire et un miroir froid pendant 5 minutes.",
  aAider: [
    { id: "jacob", nom: "Jacob L.", initiales: "JL" },
    { id: "naomi", nom: "Naomi K.", initiales: "NK" },
    { id: "felix", nom: "Félix G.", initiales: "FG" },
  ],
  retard: 9,
};
export const PrfCorrection: Travail = {
  id: "naomi",
  titre: "Écrire sur la forêt",
  eleve: { nom: "Naomi K.", prenom: "Naomi" },
  place: { n: 1, total: 12 },
  texte: "Dans la forêt boréale, il y a des sapins et des orignaux. En automne, le mélèze perd ses aiguilles.",
  consigne: "",
  suggestion: "le mélèze est bien décrit. Il manque un petit animal, demandé dans la consigne.",
  depart: { idees: "tres_bien", phrases: "bien", mot: "Tu as bien trouvé le mélèze ! Ajoute maintenant un animal plus petit." },
  envoyeLe: null,
  suivant: null,
};

const eleveSuivi = (nom: string, notes: number[], semaines: number[], blocage: string, quand: string, minutes: number): EleveSuivi => ({
  id: nom,
  nom,
  prenom: nom.split(" ")[0]!,
  notes,
  semaines,
  blocage,
  activite: { quand, minutes },
  jeux: [
    { titre: "La tour de calcul", points: Math.round(notes[2]! / 20) * 10, total: 50 },
    { titre: "Marché du tri", points: Math.round(notes[4]! / 12.5) * 10, total: 80 },
    { titre: "Pont des phrases", points: Math.round(notes[1]! / 33) * 10, total: 30 },
  ],
  aTravailler: N.fractions,
  partage: true,
});
export const Suivi: SuiviVue = {
  classe,
  classes: [classe],
  du: "21",
  au: "27 décembre",
  extrait: 28,
  notions: Object.values(N),
  freine: { notion: N.fractions, eleves: 3 },
  eleves: [
    eleveSuivi("Aïcha B.", [92, 88, 85, 78, 90], [74, 78, 80, 83, 85, 87], "Rien de bloquant. Elle peut passer au niveau suivant.", "aujourd’hui", 45),
    eleveSuivi("Félix G.", [68, 61, 55, 38, 64], [60, 58, 59, 55, 56, 57], "Il compare les dénominateurs comme des nombres entiers : 1/8 lui paraît plus grand que 1/4.", "hier", 32),
    eleveSuivi("Liam R.", [74, 70, 66, 58, 71], [61, 63, 64, 66, 67, 68], "Il répond vite et se trompe surtout en fin de partie.", "il y a 6 jours", 8),
    eleveSuivi("Maya T.", [86, 90, 79, 76, 83], [70, 74, 77, 79, 81, 83], "Quelques hésitations sur les équivalences de fractions.", "aujourd’hui", 50),
    eleveSuivi("Jacob L.", [57, 48, 52, 31, 60], [55, 53, 52, 50, 49, 50], "Il confond numérateur et dénominateur, et lit les consignes trop vite.", "il y a 2 jours", 20),
    eleveSuivi("Naomi K.", [84, 80, 71, 46, 78], [62, 65, 68, 69, 71, 72], "Elle réussit avec un dessin, mais pas encore avec les nombres seuls.", "aujourd’hui", 40),
    eleveSuivi("Zoé P.", [79, 82, 77, 69, 81], [66, 70, 72, 74, 77, 78], "Le partage en parts inégales la trompe encore.", "hier", 38),
    eleveSuivi("Samuel D.", [71, 65, 80, 62, 75], [64, 66, 67, 69, 70, 71], "L’accord du verbe dans les phrases longues.", "hier", 28),
  ],
};
export const PrfTournoi: TournoiVue = {
  classes: [classe],
  classe,
  jeux: [
    { id: "mots", nom: "Forêt des mots : la forêt boréale" },
    { id: "bingo", nom: "Bingo des nombres" },
  ],
  debut: "11 janvier 2027",
  fin: "15 janvier 2027",
  participants: 22,
  autres: 6,
};
