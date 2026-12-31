import { SUSPECTS } from "@/jeux/enquete/indices";
import type { FicheVue, Modele } from "@/ecrans/prof-b/contrats";
import { placerMots } from "@/jeux/contenu/grille";

// Une fiche inventée par type de jeu, telle que `lireFicheJeu` la rend. Sert aux essais des exports.

const l = (question: string, reponse: string, explication?: string, choix?: string[]) => ({ question, reponse, explication, choix });
const f = (modele: Modele, titre: string, lignes: FicheVue["lignes"], plus: Partial<FicheVue> = {}): FicheVue => ({ modele, titre, lignes, ...plus });
const MOTS = ["SAPIN", "ORIGNAL", "CASTOR", "MOUSSE", "HIBOU"];
export const FICHES = {
  mots: f("mots", "Les mots de la forêt", ["Je perds mes aiguilles en automne.", "Je porte un grand panache.", "Je bâtis des barrages.", "Je pousse sur les troncs, tout vert.", "Je chasse la nuit."].map((q, i) => l(q, MOTS[i]!)), { grille: placerMots(MOTS, "foret") }),
  quiz: f("quiz", "Phare du savoir", [l("Quelle est la capitale du Canada ?", "Ottawa", "La capitale est Ottawa, en Ontario.", ["Toronto", "Ottawa", "Montréal"]), l("Combien de provinces compte le Canada ?", "10", "Le Canada compte 10 provinces et 3 territoires.", ["8", "10", "13"]), l("Quel est son plus haut sommet ?", "Le mont Logan", "Il est au Yukon.", ["Le mont Logan", "Le mont Robson", "Le mont Tremblant"])]),
  paires: f("paires", "Ferme des paires", [["Poule", "Poussin"], ["Vache", "Veau"], ["Lionne", "Lionceau"], ["Brebis", "Agneau"], ["Jument", "Poulain"], ["Chèvre", "Chevreau"]].map(([a, b]) => l(a!, b!))),
  tri: f("tri", "Les états de l’eau", [["Glaçon", "Solide"], ["Pluie", "Liquide"], ["Vapeur", "Gaz"], ["Neige", "Solide"], ["Rosée", "Liquide"]].map(([a, b]) => l(a!, b!)), { categories: ["Solide", "Liquide", "Gaz"] }),
  phrase: f("phrase", "Pont des phrases", ["Les maçons construisent un grand mur", "Ma sœur lit une histoire drôle", "Le soleil brille après la pluie"].map((p) => l(p.split(" ").reverse().join(" "), p))),
  bingo: f("bingo", "La fête du bingo", [["7 × 6", "42"], ["8 × 3", "24"], ["5 × 5", "25"], ["6 × 3", "18"], ["100 − 37", "63"]].map(([a, b]) => l(a!, b!)), { cases: "42 18 56 24 35 64 12 30 27 48 36 20 15 72 40 9".split(" ") }),
  lettres: f("lettres", "L’atelier des lettres", [["Il monte les murs.", "MAÇON"], ["Il répare les tuyaux.", "PLOMBIER"], ["Elle met de la couleur sur les murs.", "PEINTRE"], ["Il fait le pain.", "BOULANGER"]].map(([a, b]) => l(a!, b!))),
  cartes: f("cartes", "La serre des souvenirs", [["snow", "neige"], ["maple", "érable"], ["squirrel", "écureuil"], ["lake", "lac"], ["butterfly", "papillon"]].map(([a, b]) => l(a!, b!))),
  trous: f("trous", "Le grand livre de la mer", [["Le béluga vit dans l’estuaire du ______.", "Saint-Laurent"], ["Ce n’est pas un poisson, c’est un ______.", "mammifère"], ["Il remonte à la surface pour ______.", "respirer"], ["Né gris, il devient ______ à l’âge adulte.", "blanc"]].map(([a, b]) => l(a!, b!))),
  frise: f("frise", "La gare du temps", [["Fondation de Québec", "1608"], ["Fondation de Montréal", "1642"], ["Naissance de la Confédération", "1867"], ["Nouveau drapeau du Canada", "1965"]].map(([a, b]) => l(a!, b!))),
  carte: f("carte", "La baie des cartes", [["Elle borde l’océan Pacifique.", "Colombie-Britannique"], ["C’est la plus grande des provinces.", "Québec"], ["Le plus vaste territoire, tout au nord.", "Nunavut"], ["Sa capitale est Winnipeg.", "Manitoba"]].map(([a, b]) => l(a!, b!))),
  enquete: f("enquete", "Le musée des énigmes", ["Son numéro est un multiple de 3.", "Son numéro est pair.", "Son numéro est plus petit que 30.", "La somme de ses deux chiffres est 9."].map((q) => l(q, "Théo")), { suspects: Object.entries(SUSPECTS).map(([nom, numero]) => ({ nom, numero })) }),
  calcul: f("calcul", "La tour de calcul", [l("7 × 8", "56", "7 × 7 = 49, puis 49 + 7.", ["54", "56", "63"]), l("45 + 38", "83", "5 + 8 = 13, on retient 1.", ["73", "85", "83"]), l("100 − 37", "63", "63 + 37 = 100.", ["67", "73", "63"])]),
} satisfies Partial<Record<Modele, FicheVue>>;
export const TYPES_JEUX = Object.keys(FICHES) as (keyof typeof FICHES)[];
