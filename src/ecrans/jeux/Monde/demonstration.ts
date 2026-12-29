// Contenu des sept jeux d'essai, repris de reference/source/Monde.dc.html. Il est public : la page d'accueil le fait
// jouer sans compte. Dans l'espace élève, les questions viendront du serveur et les réponses n'y seront pas jointes.

type Fond = { fond: string; loin: string; proche: string };
export type Quiz = Fond & { genre: "quiz"; questions: { texte: string; choix: string[]; juste: number; explication: string }[] };
export type Tri = Fond & { genre: "tri"; etals: string[]; produits: { nom: string; etal: number }[] };
export type Paires = Fond & { genre: "paires"; cartes: string[]; familles: Record<string, string> };
export type Phrases = Fond & { genre: "phrase"; phrases: { mots: string[]; reponse: string }[] };
/** Position de la première et de la dernière lettre, comptée depuis 0. */
export type Mots = Fond & { genre: "mots"; grille: string; theme: Record<string, [number, number]>; bonus: Record<string, [number, number]> };

export const JEUX = {
  mots: {
    genre: "mots",
    fond: "#1B6B3C",
    loin: "#165A32",
    proche: "#104726",
    grille: "PARBREDVOBITISEVFEUILLETSBVITEELIRACINEGNDPLIANEGBEDLUNEEPAINMDV",
    theme: { FEUILLE: [16, 22], RACINE: [33, 38], ARBRE: [1, 5], SINGE: [24, 56], LIANE: [43, 47] },
    bonus: { LUNE: [52, 55], PAIN: [57, 60], SEL: [13, 31] },
  },
  calcul: {
    genre: "quiz",
    fond: "#A8551B",
    loin: "#8F4413",
    proche: "#74350D",
    questions: [
      { texte: "7 × 8", choix: ["54", "56", "63"], juste: 1, explication: "7 × 8 = 56, car 7 × 7 = 49 et 49 + 7 = 56." },
      { texte: "45 + 38", choix: ["73", "85", "83"], juste: 2, explication: "45 + 38 = 83 : 5 + 8 = 13, on retient 1." },
      { texte: "96 ÷ 4", choix: ["24", "22", "26"], juste: 0, explication: "96 ÷ 4 = 24, car 24 × 4 = 96." },
      { texte: "La moitié de 150", choix: ["70", "75", "80"], juste: 1, explication: "La moitié de 150 est 75, car 75 + 75 = 150." },
      { texte: "100 − 37", choix: ["73", "67", "63"], juste: 2, explication: "100 − 37 = 63, car 63 + 37 = 100." },
    ],
  },
  phare: {
    genre: "quiz",
    fond: "#16298A",
    loin: "#1C62BE",
    proche: "#174F9E",
    questions: [
      { texte: "Quelle est la capitale du Canada ?", choix: ["Toronto", "Ottawa", "Montréal"], juste: 1, explication: "La capitale est Ottawa, en Ontario." },
      { texte: "Combien de provinces compte le Canada ?", choix: ["8", "10", "13"], juste: 1, explication: "Le Canada compte 10 provinces et 3 territoires." },
      { texte: "Quel est son plus haut sommet ?", choix: ["Le mont Logan", "Le mont Robson", "Le mont Tremblant"], juste: 0, explication: "Le plus haut sommet est le mont Logan, au Yukon." },
      { texte: "Quel fleuve passe devant la ville de Québec ?", choix: ["Le fleuve Fraser", "Le Yukon", "Le Saint-Laurent"], juste: 2, explication: "C’est le fleuve Saint-Laurent." },
      { texte: "Quel océan borde Halifax ?", choix: ["L’océan Atlantique", "L’océan Pacifique", "L’océan Arctique"], juste: 0, explication: "Halifax est au bord de l’océan Atlantique." },
    ],
  },
  tri: {
    genre: "tri",
    fond: "#0F6E7C",
    loin: "#0C5B67",
    proche: "#094952",
    etals: ["Fruits", "Légumes", "Céréales"],
    produits: [
      { nom: "Pomme", etal: 0 },
      { nom: "Avoine", etal: 2 },
      { nom: "Carotte", etal: 1 },
      { nom: "Bleuet", etal: 0 },
      { nom: "Blé", etal: 2 },
      { nom: "Brocoli", etal: 1 },
      { nom: "Fraise", etal: 0 },
      { nom: "Orge", etal: 2 },
    ],
  },
  eau: {
    genre: "tri",
    fond: "#1C62BE",
    loin: "#174F9E",
    proche: "#123F86",
    etals: ["Solide", "Liquide", "Gaz"],
    produits: [
      { nom: "Glaçon", etal: 0 },
      { nom: "Pluie", etal: 1 },
      { nom: "Vapeur d’eau", etal: 2 },
      { nom: "Grêle", etal: 0 },
      { nom: "Rivière", etal: 1 },
      { nom: "Neige", etal: 0 },
    ],
  },
  paires: {
    genre: "paires",
    fond: "#1B6B3C",
    loin: "#165A32",
    proche: "#104726",
    cartes: ["Poule", "Veau", "Lionne", "Agneau", "Jument", "Poussin", "Chevreau", "Vache", "Poulain", "Brebis", "Lionceau", "Chèvre"],
    familles: { Poule: "Poussin", Vache: "Veau", Lionne: "Lionceau", Brebis: "Agneau", Jument: "Poulain", Chèvre: "Chevreau" },
  },
  phrase: {
    genre: "phrase",
    fond: "#0F6E7C",
    loin: "#0C5B67",
    proche: "#094952",
    phrases: [
      { mots: ["mur", "Les", "un", "construisent", "maçons", "grand"], reponse: "Les maçons construisent un grand mur" },
      { mots: ["histoire", "lit", "Ma", "drôle", "une", "sœur"], reponse: "Ma sœur lit une histoire drôle" },
      { mots: ["après", "soleil", "pluie", "brille", "Le", "la"], reponse: "Le soleil brille après la pluie" },
    ],
  },
} satisfies Record<string, Quiz | Tri | Paires | Phrases | Mots>;

export type IdJeu = keyof typeof JEUX;
export type Jeu = Quiz | Tri | Paires | Phrases | Mots;
export const jeu = (id: IdJeu): Jeu => JEUX[id];

/** Le joueur montré sur la page d'accueil. */
export const JOUEUR_DEMO = { prenom: "Naomi", niveau: 4, briques: 340 };
export const MISSION_DEMO = { classe: "4e A", texte: "Trier les états de l'eau avant vendredi", jeu: "eau" } as const satisfies { classe: string; texte: string; jeu: IdJeu };
