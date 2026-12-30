import * as t from "../schema";
import { ajouter, demoId, le, type BaseDemo } from "./outils";
import { u } from "./personnes";

export const j = (nom: string) => demoId(`jeu:${nom}`);
export const jv = (nom: string) => demoId(`jeu-version:${nom}`);
export const ligneJeu = (jeu: string, n: number) => demoId(`jeu-ligne:${jeu}:${n}`);
export const cours = (nom: string) => demoId(`cours:${nom}`);

export const NOTIONS = [
  ["vocabulaire", "Vocabulaire", "francais"],
  ["phrases", "Phrases", "francais"],
  ["calcul", "Calcul", "mathematique"],
  ["fractions", "Fractions", "mathematique"],
  ["sciences", "Sciences", "sciences"],
  ["lecture", "Lecture", "francais"],
  ["accord_verbe", "Accord du verbe", "francais"],
] as const;

type Modele = [slug: string, nom: string, ile: string, matieres: string, archipel: number, besoin: string | null, bornes: string | null];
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

const COURS: [cle: string, proprietaire: string, titre: string, matiere: (typeof t.courses.$inferInsert)["subject"], jour: string, phrases: string[]][] = [
  ["eau", "melanie.gagnon", "Les états de l’eau", "sciences", "2026-12-18", ["L’eau existe sous trois états : solide, liquide et gazeux.", "Quand il fait très froid, l’eau liquide gèle et devient de la glace.", "Chauffée, l’eau se transforme en vapeur, un gaz invisible.", "La pluie est liquide ; la neige et la grêle sont solides."]],
  ["boreale", "melanie.gagnon", "La forêt boréale", "sciences", "2026-12-28", ["La forêt boréale traverse le Canada d’est en ouest.", "Ses arbres sont surtout des conifères, comme l’épinette et le sapin.", "L’orignal et le lynx y vivent toute l’année.", "En automne, le mélèze perd ses aiguilles."]],
  ["fractions-simples", "melanie.gagnon", "Les fractions simples", "mathematique", "2026-12-10", ["Une fraction représente des parties égales d’un tout."]],
  ["nf", "david.lavoie", "La Nouvelle-France", "univers_social", "2026-12-20", ["En 1534, Jacques Cartier plante une croix à Gaspé.", "En 1608, Samuel de Champlain fonde Québec.", "En 1634, Trois-Rivières est fondée au bord du Saint-Laurent.", "En 1642, Maisonneuve fonde Ville-Marie, la future Montréal."]],
  ["fr", "sophie.roy.fleuve", "Les fractions", "mathematique", "2026-12-19", ["Une fraction représente des parties égales d’un tout.", "Le numérateur indique combien de parties on prend.", "Le dénominateur indique en combien de parties le tout est partagé.", "Un demi est égal à deux quarts."]],
];

type Ligne = [question: string, reponse: string, explication?: string, choix?: string[], idee?: string];
interface Jeu {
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
const EAU: [string, string, number][] = [["Glaçon", "Solide", 1], ["Pluie", "Liquide", 3], ["Vapeur d’eau", "Gaz", 2], ["Grêle", "Solide", 3], ["Rivière", "Liquide", 3], ["Neige", "Solide", 3], ["Buée", "Gaz", 2], ["Jus", "Liquide", 0], ["Lait", "Liquide", 0], ["Glace", "Solide", 1]];
const MOTS_FORET: Ligne[] = [["Je perds mes aiguilles en automne", "MELEZE"], ["Je porte un grand panache", "ORIGNAL"], ["Je bâtis des barrages", "CASTOR"], ["Je pousse sur les troncs, tout vert", "MOUSSE"], ["Je suis un félin aux oreilles pointues", "LYNX"], ["Mes cônes pendent des branches", "EPINETTE"], ["On me coupe à Noël", "SAPIN"], ["Je tape sur les troncs", "PIC"], ["Je hulule la nuit", "HIBOU"], ["Je suis bleu et je pousse au sol", "BLEUET"], ["Mon écorce est blanche", "BOULEAU"], ["Je dors tout l’hiver", "OURS"]];
const fractions: Ligne[] = Array.from({ length: 13 }, (_, i): Ligne => [`1/${i + 3} + 1/${i + 3}`, `2/${i + 3}`, "On additionne les numérateurs. Le dénominateur ne change pas."]);

export const JEUX: Jeu[] = [
  // Jeux d'Architect, avec le contenu de Monde et d'Arcade.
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
  { cle: "soustractions", modele: "calcul", titre: "Tour de calcul : les soustractions", matiere: "mathematique", notion: "calcul", annee: 4, lignes: [["100 − 37", "63", "100 − 37 = 63, car 63 + 37 = 100."], ["82 − 45", "37", "82 − 45 = 37, car 37 + 45 = 82."]] },
  { cle: "bingo-nombres", modele: "bingo", titre: "Bingo des nombres", matiere: "mathematique", notion: "calcul", annee: 4, lignes: [["12 − 5", "7"], ["20 − 9", "11"], ["15 − 6", "9"], ["30 − 14", "16"]] },
  { cle: "animaux", modele: "tri", titre: "Animaux d'ici : où vivent-ils ?", matiere: "sciences", annee: 4, contenu: { etals: ["Forêt", "Eau"] }, lignes: [["Orignal", "Forêt"], ["Béluga", "Eau"], ["Lynx", "Forêt"], ["Truite", "Eau"], ["Castor", "Eau"]] },
  { cle: "bingo-multi", modele: "bingo", titre: "Bingo des multiplications", matiere: "mathematique", notion: "calcul", annee: 4, lignes: [["7 × 6", "42"], ["8 × 3", "24"], ["6 × 3", "18"], ["8 × 7", "56"]] },
  { cle: "enquete-musee", modele: "enquete", titre: "L'enquête du musée", matiere: "logique", annee: 4, lignes: [["Son numéro est pair.", "Théo"], ["Son numéro est plus petit que 30.", "Théo"], ["La somme de ses deux chiffres est 9.", "Théo"]] },
  // Jeux de Mélanie.
  { cle: "eau", de: "melanie.gagnon", modele: "tri", titre: "Marché du tri : les états de l’eau", matiere: "sciences", annee: 4, notion: "sciences", minutes: 10, origine: "ia", cours: "eau", contenu: { etals: ["Solide", "Liquide", "Gaz"] }, lignes: EAU.map(([q, r]): Ligne => (q === "Buée" ? [q, r, "La buée vient de la vapeur.", ["Solide", "Liquide", "Gaz"], "Montrer une bouilloire et un miroir froid pendant 5 minutes."] : [q, r, undefined, ["Solide", "Liquide", "Gaz"]])) },
  { cle: "boreale-mots", de: "melanie.gagnon", modele: "mots", titre: "Forêt des mots : la forêt boréale", matiere: "francais", annee: 4, notion: "vocabulaire", minutes: 10, lignes: MOTS_FORET },
  { cle: "fractions", de: "melanie.gagnon", modele: "calcul", titre: "Tour de calcul : fractions", matiere: "mathematique", annee: 4, notion: "fractions", minutes: 10, lignes: fractions },
  { cle: "trouver-mot", de: "melanie.gagnon", modele: "mots", titre: "Trouver le mot : les parties de l'arbre", matiere: "sciences", annee: 4, notion: "vocabulaire", lignes: ["RACINE", "TRONC", "FEUILLE", "BRANCHE", "ECORCE"].map((m): Ligne => [m, m]) },
  { cle: "quiz-foret", de: "melanie.gagnon", modele: "quiz", titre: "Quiz : la forêt", matiere: "sciences", annee: 4, notion: "sciences", minutes: 20, lignes: [["Quel arbre perd ses aiguilles en automne ?", "Le mélèze", "Ses aiguilles deviennent dorées, puis tombent. Les autres conifères les gardent.", ["Le sapin", "Le mélèze", "L'épinette", "Le pin"]], ...MOTS_FORET.slice(1, 10)] },
  { cle: "metiers", de: "melanie.gagnon", modele: "paires", titre: "Les métiers du chantier", matiere: "francais", annee: 4, lignes: [["maçon", "Il monte les murs"], ["plombier", "Il pose les tuyaux"], ["peintre", "Il colore les murs"], ["architecte", "Il dessine les plans"], ["menuisier", "Il travaille le bois"]] },
  // Bibliothèque et relecture.
  { cle: "biblio-foret", de: "julie.benoit", modele: "mots", titre: "Les mots de la forêt", matiere: "francais", annee: 4, lignes: MOTS_FORET },
  { cle: "biblio-nf", de: "marc.tremblay", modele: "frise", titre: "La Nouvelle-France", matiere: "univers_social", annee: 4, lignes: [["Cartier à Gaspé", "1534"], ["Fondation de Québec", "1608"], ["Fondation de Trois-Rivières", "1634"], ["Fondation de Ville-Marie", "1642"]] },
  { cle: "biblio-mer", de: "sophie.roy.fleuve", modele: "trous", titre: "Lire un texte sur la mer", matiere: "francais", annee: 4, lignes: [["Le béluga vit dans l’estuaire du ______.", "Saint-Laurent"], ["Ce n’est pas un poisson, c’est un ______.", "mammifère"], ["Il remonte à la surface pour ______.", "respirer"]] },
  { cle: "relire-foret", de: "julie.benoit", modele: "mots", titre: "Les mots de la forêt", matiere: "francais", annee: 4, lignes: MOTS_FORET.map((l): Ligne => (l[1] === "MOUSSE" ? ["Je suis vert", "MOUSSE"] : l)) },
  { cle: "relire-provinces", de: "david.lavoie", modele: "quiz", titre: "Quiz : les provinces du Canada", matiere: "univers_social", annee: 5, lignes: [["Combien de provinces compte le Canada ?", "10"]] },
  { cle: "relire-homophones", de: "sophie.roy.fleuve", modele: "paires", titre: "Paires : les homophones", matiere: "francais", annee: 5, lignes: [["mer", "mère"]] },
  { cle: "relire-corps", de: "nadia.benali", modele: "cartes", titre: "Fiche : le corps humain", matiere: "sciences", annee: 5, origine: "import", lignes: [["Le cœur", "Il pousse le sang"]] },
  { cle: "relire-multiples", de: "emilie.nguyen", modele: "bingo", titre: "Bingo : les multiples", matiere: "mathematique", annee: 5, lignes: [["Un multiple de 7", "21"]] },
  ...["les nombres pairs", "les saisons", "les verbes en -er", "les planètes", "les solides", "les synonymes"].map((s, i): Jeu => ({ cle: `relire-${i}`, de: `enseignant${i + 1}`, modele: "quiz", titre: `Quiz : ${s}`, matiere: i % 2 ? "sciences" : "mathematique", annee: 4, lignes: [[`Question sur ${s}`, "Oui"]] })),
];

export async function semerContenu(db: BaseDemo) {
  await ajouter(db, t.skills, NOTIONS.map(([slug, name, subject], position) => ({ slug, name, subject, position })));
  await ajouter(db, t.gameTemplates, MODELES.map(([slug, name, islandName, subjectsLabel, archipelago, aiNeed, aiLimits], position) => ({ slug, name, islandName, subjectsLabel, archipelago, position, aiNeed, aiLimits, offeredToTeachers: true })));
  await ajouter(db, t.gameTemplateVersions, [
    { id: demoId("modele:mots:2"), templateSlug: "mots", version: 2, status: "retiree" as const, settings: { lettres: "3 à 6", mots: 8, diagonales: false, indice: true, voix: true }, publishedAt: le("2026-09-01") },
    { id: demoId("modele:mots:3"), templateSlug: "mots", version: 3, status: "en_service" as const, settings: { lettres: "4 à 8", mots: 8, diagonales: false, indice: true, voix: true }, publishedAt: le("2026-11-10") },
    ...MODELES.filter(([s]) => s !== "mots").map(([s]) => ({ id: demoId(`modele:${s}:1`), templateSlug: s, version: 1, status: "en_service" as const, publishedAt: le("2026-08-20") })),
  ]);

  await ajouter(db, t.courses, COURS.map(([cle, de, title, subject, jour]) => ({ id: cours(cle), ownerId: u(de), title, subject, grade: 4, status: "pret" as const, createdAt: le(jour) })));
  await ajouter(db, t.courseSentences, COURS.flatMap(([cle, , , , , phrases]) => phrases.map((body, i) => ({ id: demoId(`phrase:${cle}:${i}`), courseId: cours(cle), position: i + 1, body }))));

  const phraseDe = (cle: string, n: number) => COURS.find((x) => x[0] === cle)![5][n]!;
  await ajouter(db, t.games, JEUX.map((x) => ({
    id: j(x.cle), ownerId: x.de ? u(x.de) : null, templateSlug: x.modele, courseId: x.cours ? cours(x.cours) : null, title: x.titre, subject: x.matiere, grade: x.annee ?? null,
    skillSlug: x.notion ?? null, minutes: x.minutes ?? null, origin: x.origine ?? ("manuel" as const), status: "pret" as const, createdAt: le("2026-12-01"),
  })));
  await ajouter(db, t.gameVersions, JEUX.map((x) => ({
    id: jv(x.cle), gameId: j(x.cle), version: 1, templateVersionId: demoId(x.modele === "mots" ? "modele:mots:3" : `modele:${x.modele}:1`), content: x.contenu ?? {}, validatedBy: x.de ? u(x.de) : u("emilie.nguyen"), validatedAt: le("2026-12-01"), createdAt: le("2026-12-01"),
  })));
  await ajouter(db, t.gameItems, JEUX.flatMap((x) => x.lignes.map(([prompt, answer, explanation, choices, teacherTip], i) => {
    const source = x.cle === "eau" ? EAU[i]![2] : null;
    return { id: ligneJeu(x.cle, i), gameVersionId: jv(x.cle), position: i + 1, prompt, answer, explanation, choices, teacherTip, byAi: source !== null, sentenceId: source === null ? null : demoId(`phrase:eau:${source}`), sourceText: source === null ? null : phraseDe("eau", source), validatedAt: le("2026-12-01") };
  })));

  // Bibliothèque : 6 jeux publiés, 12 en attente dont le plus ancien depuis 3 jours.
  const biblio = (cle: string, de: string | null, authorLabel: string, subjectLabel: string, plus: Partial<typeof t.libraryItems.$inferInsert> = {}) => ({ id: demoId(`biblio:${cle}`), gameId: j(cle), sharedBy: de ? u(de) : null, authorLabel, subjectLabel, status: "publie" as const, submittedAt: le("2026-12-01"), publishedAt: le("2026-12-02"), ...plus });
  const attente = (cle: string, de: string, label: string, toCheck: "exactitude" | "orthographe" | "droit_images" | "niveau", jour: string) => biblio(cle, de, label, "4e année", { status: "en_attente", publishedAt: null, toCheck, submittedAt: le(jour, "09:00") });
  await ajouter(db, t.libraryItems, [
    biblio("biblio-foret", "julie.benoit", "Julie B.", "Français, 4e année"),
    biblio("animaux", null, "l'équipe Architect", "Science, 4e année"),
    biblio("biblio-nf", "marc.tremblay", "Marc T.", "Univers social, 4e année"),
    biblio("bingo-multi", null, "l'équipe Architect", "Mathématique, 4e année"),
    biblio("biblio-mer", "sophie.roy.fleuve", "Sophie R.", "Français, 4e année"),
    biblio("enquete-musee", null, "l'équipe Architect", "Logique, en équipe"),
    attente("eau", "melanie.gagnon", "Mélanie G.", "exactitude", "2026-12-26"),
    attente("relire-provinces", "david.lavoie", "David L.", "exactitude", "2026-12-27"),
    attente("relire-homophones", "sophie.roy.fleuve", "Sophie R.", "orthographe", "2026-12-27"),
    attente("relire-corps", "nadia.benali", "Nadia B.", "droit_images", "2026-12-28"),
    attente("relire-multiples", "emilie.nguyen", "Émilie N.", "niveau", "2026-12-28"),
    attente("relire-foret", "julie.benoit", "Julie B.", "exactitude", "2026-12-28"),
    ...Array.from({ length: 6 }, (_, i) => attente(`relire-${i}`, `enseignant${i + 1}`, "Anonyme", "niveau", "2026-12-29")),
  ]);
  await ajouter(db, t.reports, ["biblio-nf", "biblio-mer", "animaux"].map((cle, i) => ({ id: demoId(`signalement:${cle}`), targetKind: "bibliotheque" as const, targetId: demoId(`biblio:${cle}`), reason: ["Une date à vérifier", "Un mot mal écrit", "Une image peu lisible"][i]!, reportedBy: u("marc.tremblay"), createdAt: le("2026-12-28") })));

  // IA : les douze essais du cours sur l'eau, puis deux jeux à relire sur la forêt boréale.
  const manque = ["frise", "carte"];
  const tres = ["quiz", "tri", "trous"];
  const proposition = (coursCle: string, de: string, modele: string, status: "pret" | "valide", fit: "tres_adapte" | "adapte" | "informations_manquantes", result: Record<string, unknown> | null, fitReason: string | null = null) => ({ id: demoId(`ia:${coursCle}:${modele}`), userId: u(de), kind: "proposition" as const, courseId: cours(coursCle), templateSlug: modele, status, fit, fitReason, result, startedAt: le("2026-12-18", "10:00"), finishedAt: new Date(le("2026-12-18", "10:00").getTime() + 18_000), createdAt: le("2026-12-18", "10:00") });
  const lignesTri = [["Glace", "Étal : Solide", 2], ["Pluie", "Étal : Liquide", 4], ["Vapeur", "Étal : Gaz", 3], ["Neige", "Étal : Solide", 4]].map(([texte, reponse, phrase]) => ({ texte, reponse, phrase }));
  await ajouter(db, t.aiJobs, [
    ...MODELES.filter((x) => x[5]).map(([m]) => proposition("eau", "melanie.gagnon", m, m === "quiz" ? "valide" : "pret", manque.includes(m) ? "informations_manquantes" : tres.includes(m) ? "tres_adapte" : "adapte", m === "tri" ? { lignes: lignesTri } : null, m === "tri" ? "Le cours range des éléments en catégories." : null)),
    ...["tri", "mots"].map((m) => proposition("boreale", "melanie.gagnon", m, "pret", "tres_adapte", null)),
    proposition("nf", "david.lavoie", "frise", "pret", "tres_adapte", null),
    proposition("fr", "sophie.roy.fleuve", "tri", "pret", "tres_adapte", null),
  ]);
  await ajouter(db, t.usageCounters, [
    { id: demoId("quota:melanie"), userId: u("melanie.gagnon"), counter: "jeu_ia" as const, periodStart: "2026-12-29", used: 23 },
    { id: demoId("quota:david"), userId: u("david.lavoie"), counter: "jeu_ia" as const, periodStart: "2026-12-01", used: 3 },
    { id: demoId("quota:julie"), userId: u("julie.benoit"), counter: "jeu_ia" as const, periodStart: "2026-12-01", used: 5 },
  ]);
  await ajouter(db, t.exports_, [{ id: demoId("export:foret"), userId: u("melanie.gagnon"), gameId: j("biblio-foret"), kind: "fiche", format: "docx", options: { corrige: true, gros: false, niveaux: false }, fileName: "les-mots-de-la-foret.docx", pages: 3, status: "pret", expiresAt: le("2027-01-05"), createdAt: le("2026-12-29", "19:00") }]);
}
