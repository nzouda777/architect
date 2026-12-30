import type * as t from "../schema";

export const NOTIONS = [
  ["vocabulaire", "Vocabulaire", "francais"],
  ["phrases", "Phrases", "francais"],
  ["calcul", "Calcul", "mathematique"],
  ["fractions", "Fractions", "mathematique"],
  ["sciences", "Sciences", "sciences"],
  ["lecture", "Lecture", "francais"],
  ["accord_verbe", "Accord du verbe", "francais"],
] as const;

export type Modele = [slug: string, nom: string, ile: string, matieres: string, archipel: number, besoin: string | null, bornes: string | null];
/** Textes d'AdminIATypes et d'AdminJeux. La tour de calcul n'est pas proposée à l'IA. */
export const MODELES: Modele[] = [
  ["mots", "Trouver le mot", "Forêt des mots", "Français, sciences", 1, "des mots courts du thème", "4 à 8 mots, 10 lettres au plus"],
  ["quiz", "Tour de quiz", "Phare du savoir", "Toutes", 1, "des faits à vérifier", "3 à 10 questions, 3 choix, une explication"],
  ["paires", "Paires", "Ferme des paires", "Français, langues", 1, "des mots et leur définition", "4 à 8 paires"],
  ["tri", "Marché du tri", "Marché du tri", "Sciences, grammaire", 1, "des catégories et des exemples", "2 ou 3 étals, 5 à 12 éléments"],
  ["phrase", "Pont des phrases", "Pont des phrases", "Français", 1, "des phrases à retenir", "3 à 5 phrases, 14 mots au plus"],
  ["bingo", "Bingo", "Fête du bingo", "Toutes", 2, "des réponses courtes", "4 indices au moins, 16 cases"],
  ["lettres", "Lettres mélangées", "Atelier des lettres", "Orthographe", 2, "des mots à bien écrire", "4 à 6 mots avec un indice"],
  ["cartes", "Cartes mémoire", "Serre des souvenirs", "Toutes", 2, "ce qu’il faut savoir par cœur", "4 à 20 cartes"],
  ["trous", "Texte à trous", "Grand livre de la mer", "Français, histoire", 2, "un texte et ses mots importants", "3 à 8 trous"],
  ["frise", "Frise du temps", "Gare du temps", "Histoire", 2, "des dates ou des étapes", "4 à 6 événements"],
  ["carte", "Carte à explorer", "Baie des cartes", "Géographie", 2, "des lieux réels", "4 à 8 lieux"],
  ["enquete", "Enquête en équipe", "Musée des énigmes", "Toutes", 2, "des indices qui mènent à une réponse", "3 ou 4 indices, une solution"],
  ["calcul", "Tour de calcul", "Chantier des nombres", "Mathématique", 1, null, null],
];

export type Ligne = [question: string, reponse: string, explication?: string, choix?: string[], idee?: string];
export interface Jeu {
  cle: string;
  modele: string;
  titre: string;
  matiere: (typeof t.games.$inferInsert)["subject"];
  de?: string;
  annee?: number;
  notion?: string;
  minutes?: number;
  origine?: "ia" | "manuel" | "import";
  cours?: string;
  contenu?: Record<string, unknown>;
  lignes: Ligne[];
}
/** Un jeu d'Architect par modèle, avec le contenu de Monde et d'Arcade : ce que joue un élève sans devoir, et ce qu'un tournoi propose. */
export const JEUX_ARCHITECT: Jeu[] = [
  { cle: "archi-mots", modele: "mots", titre: "Forêt des mots", matiere: "francais", notion: "vocabulaire", contenu: { grille: "PARBREDVOBITISEVFEUILLETSBVITEELIRACINEGNDPLIANEGBEDLUNEEPAINMDV", colonnes: 8, bonus: ["LUNE", "PAIN", "SEL"] }, lignes: ["FEUILLE", "RACINE", "ARBRE", "SINGE", "LIANE"].map((m): Ligne => [m, m]) },
  { cle: "archi-calcul", modele: "calcul", titre: "La tour de calcul", matiere: "mathematique", notion: "calcul", lignes: [["7 × 8", "56", "7 × 8 = 56, car 7 × 7 = 49 et 49 + 7 = 56.", ["54", "56", "63"]], ["45 + 38", "83", "45 + 38 = 83 : 5 + 8 = 13, on retient 1.", ["73", "85", "83"]], ["96 ÷ 4", "24", "96 ÷ 4 = 24, car 24 × 4 = 96.", ["24", "22", "26"]], ["La moitié de 150", "75", "La moitié de 150 est 75, car 75 + 75 = 150.", ["70", "75", "80"]], ["100 − 37", "63", "100 − 37 = 63, car 63 + 37 = 100.", ["73", "67", "63"]]] },
  { cle: "archi-quiz", modele: "quiz", titre: "Phare du savoir", matiere: "univers_social", lignes: [["Quelle est la capitale du Canada ?", "Ottawa", "La capitale est Ottawa, en Ontario.", ["Toronto", "Ottawa", "Montréal"]], ["Combien de provinces compte le Canada ?", "10", "Le Canada compte 10 provinces et 3 territoires.", ["8", "10", "13"]], ["Quel est son plus haut sommet ?", "Le mont Logan", "Le plus haut sommet est le mont Logan, au Yukon.", ["Le mont Logan", "Le mont Robson", "Le mont Tremblant"]], ["Quel fleuve passe devant la ville de Québec ?", "Le Saint-Laurent", "C’est le fleuve Saint-Laurent.", ["Le fleuve Fraser", "Le Yukon", "Le Saint-Laurent"]], ["Quel océan borde Halifax ?", "L’océan Atlantique", "Halifax est au bord de l’océan Atlantique.", ["L’océan Atlantique", "L’océan Pacifique", "L’océan Arctique"]]] },
  { cle: "archi-tri", modele: "tri", titre: "Marché du tri", matiere: "sciences", notion: "sciences", contenu: { etals: ["Fruits", "Légumes", "Céréales"] }, lignes: [["Pomme", "Fruits"], ["Avoine", "Céréales"], ["Carotte", "Légumes"], ["Bleuet", "Fruits"], ["Blé", "Céréales"], ["Brocoli", "Légumes"], ["Fraise", "Fruits"], ["Orge", "Céréales"]] },
  { cle: "archi-paires", modele: "paires", titre: "Ferme des paires", matiere: "francais", lignes: [["Poule", "Poussin"], ["Vache", "Veau"], ["Lionne", "Lionceau"], ["Brebis", "Agneau"], ["Jument", "Poulain"], ["Chèvre", "Chevreau"]] },
  { cle: "archi-phrase", modele: "phrase", titre: "Pont des phrases", matiere: "francais", notion: "phrases", lignes: ["Les maçons construisent un grand mur", "Ma sœur lit une histoire drôle", "Le soleil brille après la pluie"].map((p): Ligne => [p.split(" ").reverse().join(" "), p]) },
  { cle: "archi-lettres", modele: "lettres", titre: "L’atelier des lettres", matiere: "francais", minutes: 4, lignes: [["Il monte les murs.", "MAÇON"], ["Il répare les tuyaux.", "PLOMBIER"], ["Elle met de la couleur sur les murs.", "PEINTRE"], ["Il fait le pain.", "BOULANGER"]] },
  { cle: "archi-bingo", modele: "bingo", titre: "La fête du bingo", matiere: "mathematique", minutes: 5, contenu: { carte: [42, 18, 56, 24, 35, 64, 12, 30, 27, 48, 36, 20, 15, 72, 40, 9] }, lignes: [["7 × 6", "42"], ["8 × 3", "24"], ["5 × 5", "25"], ["6 × 3", "18"], ["9 × 9", "81"], ["8 × 7", "56"]] },
  { cle: "archi-cartes", modele: "cartes", titre: "La serre des souvenirs", matiere: "anglais", minutes: 3, lignes: [["snow", "neige", "The snow is white."], ["maple", "érable", "This maple is red."], ["squirrel", "écureuil", "The squirrel is fast."], ["lake", "lac", "We swim in the lake."], ["butterfly", "papillon", "I see a butterfly."]] },
  { cle: "archi-trous", modele: "trous", titre: "Le grand livre de la mer", matiere: "francais", notion: "lecture", minutes: 5, contenu: { intrus: ["écailles"] }, lignes: [["Le béluga vit dans l’estuaire du ______.", "Saint-Laurent"], ["Ce n’est pas un poisson, c’est un ______.", "mammifère"], ["Il remonte à la surface pour ______.", "respirer"], ["Né gris, il devient ______ à l’âge adulte.", "blanc"], ["On le surnomme « canari des mers », car il produit beaucoup de ______.", "sons"]] },
  { cle: "archi-frise", modele: "frise", titre: "La gare du temps", matiere: "univers_social", minutes: 4, lignes: [["Fondation de Québec", "1608"], ["Fondation de Montréal", "1642"], ["Naissance de la Confédération", "1867"], ["Fin du chemin de fer vers le Pacifique", "1885"], ["Nouveau drapeau du Canada", "1965"]] },
  { cle: "archi-carte", modele: "carte", titre: "La baie des cartes", matiere: "univers_social", minutes: 4, lignes: [["Elle borde l’océan Pacifique.", "BC"], ["C’est la plus grande des provinces.", "QC"], ["Le plus vaste territoire, tout au nord.", "NU"], ["Entre les Rocheuses et la Saskatchewan.", "AB"], ["La province la plus à l’est.", "NL"], ["Sa capitale est Winnipeg.", "MB"]] },
  { cle: "archi-enquete", modele: "enquete", titre: "Le musée des énigmes", matiere: "logique", minutes: 8, contenu: { suspects: { Luce: 12, "Théo": 18, "Inès": 25, Hugo: 27, Rose: 30, Milo: 36 } }, lignes: [["Son numéro est un multiple de 3.", "Théo"], ["Son numéro est pair.", "Théo"], ["Son numéro est plus petit que 30.", "Théo"], ["La somme de ses deux chiffres est 9.", "Théo"]] },
];
