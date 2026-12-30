import { eq } from "drizzle-orm";
import { placerMots } from "../../../jeux/contenu/grille";
import * as t from "../schema";
import { lignesJeux, MODELES, socleId, versionModele, type Jeu, type Ligne } from "../socle";
import { ajouter, demoId, le, type BaseDemo } from "./outils";
import { u } from "./personnes";

/** Les jeux `archi-…` viennent du socle. Les autres n'existent que dans la démonstration. */
const id = (jeu: string, nom: string) => (jeu.startsWith("archi-") ? socleId(nom) : demoId(nom));
export const j = (nom: string) => id(nom, `jeu:${nom}`);
export const jv = (nom: string) => id(nom, `jeu-version:${nom}`);
export const ligneJeu = (jeu: string, n: number) => id(jeu, `jeu-ligne:${jeu}:${n}`);
export const cours = (nom: string) => demoId(`cours:${nom}`);

const COURS: [cle: string, proprietaire: string, titre: string, matiere: (typeof t.courses.$inferInsert)["subject"], jour: string, phrases: string[]][] = [
  ["eau", "melanie.gagnon", "Les états de l’eau", "sciences", "2026-12-18", ["L’eau existe sous trois états : solide, liquide et gazeux.", "Quand il fait très froid, l’eau liquide gèle et devient de la glace.", "Chauffée, l’eau se transforme en vapeur, un gaz invisible.", "La pluie est liquide ; la neige et la grêle sont solides."]],
  ["boreale", "melanie.gagnon", "La forêt boréale", "sciences", "2026-12-28", ["La forêt boréale traverse le Canada d’est en ouest.", "Ses arbres sont surtout des conifères, comme l’épinette et le sapin.", "L’orignal et le lynx y vivent toute l’année.", "En automne, le mélèze perd ses aiguilles."]],
  ["fractions-simples", "melanie.gagnon", "Les fractions simples", "mathematique", "2026-12-10", ["Une fraction représente des parties égales d’un tout."]],
  ["nf", "david.lavoie", "La Nouvelle-France", "univers_social", "2026-12-20", ["En 1534, Jacques Cartier plante une croix à Gaspé.", "En 1608, Samuel de Champlain fonde Québec.", "En 1634, Trois-Rivières est fondée au bord du Saint-Laurent.", "En 1642, Maisonneuve fonde Ville-Marie, la future Montréal."]],
  ["fr", "sophie.roy.fleuve", "Les fractions", "mathematique", "2026-12-19", ["Une fraction représente des parties égales d’un tout.", "Le numérateur indique combien de parties on prend.", "Le dénominateur indique en combien de parties le tout est partagé.", "Un demi est égal à deux quarts."]],
];

const EAU: [string, string, number][] = [["Glaçon", "Solide", 1], ["Pluie", "Liquide", 3], ["Vapeur d’eau", "Gaz", 2], ["Grêle", "Solide", 3], ["Rivière", "Liquide", 3], ["Neige", "Solide", 3], ["Buée", "Gaz", 2], ["Jus", "Liquide", 0], ["Lait", "Liquide", 0], ["Glace", "Solide", 1]];
const MOTS_FORET: Ligne[] = [["Je perds mes aiguilles en automne", "MELEZE"], ["Je porte un grand panache", "ORIGNAL"], ["Je bâtis des barrages", "CASTOR"], ["Je pousse sur les troncs, tout vert", "MOUSSE"], ["Je suis un félin aux oreilles pointues", "LYNX"], ["Mes cônes pendent des branches", "EPINETTE"], ["On me coupe à Noël", "SAPIN"], ["Je tape sur les troncs", "PIC"], ["Je hulule la nuit", "HIBOU"], ["Je suis bleu et je pousse au sol", "BLEUET"], ["Mon écorce est blanche", "BOULEAU"], ["Je dors tout l’hiver", "OURS"]];
const MOTS_ARBRE: Ligne[] = ["RACINE", "TRONC", "FEUILLE", "BRANCHE", "ECORCE"].map((m) => [m, m]);
const grille = (l: readonly Ligne[], graine: string) => ({ ...placerMots(l.map((x) => x[1]), graine) });
const QUIZ_FORET: Ligne[] = [
  ["Quel arbre perd ses aiguilles en automne ?", "Le mélèze", "Ses aiguilles deviennent dorées, puis tombent. Les autres conifères les gardent.", ["Le sapin", "Le mélèze", "L'épinette", "Le pin"]],
  ["Je porte un grand panache", "ORIGNAL", "Le panache de l'orignal tombe chaque hiver, puis repousse.", ["CASTOR", "ORIGNAL", "LYNX"]],
  ["Je bâtis des barrages", "CASTOR", "Le castor bâtit avec des branches et de la boue.", ["CASTOR", "HIBOU", "OURS"]],
  ["Je pousse sur les troncs, tout vert", "MOUSSE", "La mousse aime l'ombre et l'humidité.", ["BLEUET", "SAPIN", "MOUSSE"]],
  ["Je suis un félin aux oreilles pointues", "LYNX", "Le lynx a une touffe de poils au bout des oreilles.", ["LYNX", "OURS", "CASTOR"]],
  ["Mes cônes pendent des branches", "EPINETTE", "Les cônes de l'épinette pendent. Ceux du sapin se tiennent debout.", ["SAPIN", "EPINETTE", "BOULEAU"]],
  ["On me coupe à Noël", "SAPIN", "Le sapin garde ses aiguilles longtemps après la coupe.", ["BOULEAU", "MELEZE", "SAPIN"]],
  ["Je tape sur les troncs", "PIC", "Le pic cherche des insectes sous l'écorce.", ["PIC", "HIBOU", "LYNX"]],
  ["Je hulule la nuit", "HIBOU", "Le hibou chasse la nuit et entend très bien.", ["PIC", "HIBOU", "ORIGNAL"]],
  ["Je suis bleu et je pousse au sol", "BLEUET", "Le bleuet est un petit fruit de la forêt.", ["MOUSSE", "EPINETTE", "BLEUET"]],
];
const QUIZ_A_RELIRE: [sujet: string, matiere: Jeu["matiere"], lignes: Ligne[]][] = [
  ["les nombres pairs", "mathematique", [["Quel nombre est pair ?", "14", "14 se partage en deux parts égales : 7 et 7.", ["13", "14", "15"]], ["Quel nombre est impair ?", "9", "9 ne se partage pas en deux parts égales.", ["6", "8", "9"]], ["Quel chiffre termine un nombre pair ?", "2", "Un nombre pair finit par 0, 2, 4, 6 ou 8.", ["2", "3", "7"]]]],
  ["les saisons", "sciences", [["Combien y a-t-il de saisons ?", "4", "Le printemps, l'été, l'automne et l'hiver.", ["3", "4", "5"]], ["Quelle saison suit l'hiver ?", "Le printemps", "Le printemps commence en mars.", ["L'été", "L'automne", "Le printemps"]], ["Quand les jours sont-ils les plus longs ?", "En été", "Le jour le plus long est vers le 21 juin.", ["En été", "En hiver", "En automne"]]]],
  ["les verbes en -er", "francais", [["Quel verbe finit en -er ?", "Chanter", "« Chanter » finit par -er.", ["Finir", "Chanter", "Prendre"]], ["Complète : nous ___ (jouer).", "jouons", "Avec « nous », un verbe en -er finit par -ons.", ["jouez", "jouent", "jouons"]], ["Complète : tu ___ (parler).", "parles", "Avec « tu », un verbe en -er finit par -es.", ["parles", "parle", "parlent"]]]],
  ["les planètes", "sciences", [["Quelle planète est la plus proche du Soleil ?", "Mercure", "Mercure fait le tour du Soleil en 88 jours.", ["Vénus", "Mercure", "Mars"]], ["Sur quelle planète vivons-nous ?", "La Terre", "La Terre est la troisième planète.", ["Mars", "Jupiter", "La Terre"]], ["Quelle est la plus grande planète ?", "Jupiter", "Jupiter est la plus grande planète du système solaire.", ["Jupiter", "Saturne", "Neptune"]]]],
  ["les solides", "mathematique", [["Combien de faces a un cube ?", "6", "Un cube a six faces carrées.", ["4", "6", "8"]], ["Quel solide roule dans tous les sens ?", "La boule", "La boule n'a aucune face plate.", ["Le cube", "Le cône", "La boule"]], ["Quelle forme a la base d'un cylindre ?", "Un disque", "Un cylindre a deux disques, en haut et en bas.", ["Un disque", "Un carré", "Un triangle"]]]],
  ["les synonymes", "francais", [["Quel mot veut dire « content » ?", "Joyeux", "« Content » et « joyeux » ont presque le même sens.", ["Triste", "Joyeux", "Fâché"]], ["Quel mot veut dire « bateau » ?", "Navire", "Un navire est un grand bateau.", ["Avion", "Quai", "Navire"]], ["Quel mot veut dire « maison » ?", "Demeure", "Une demeure est l'endroit où on habite.", ["Demeure", "Jardin", "Route"]]]],
];
const fractions: Ligne[] = Array.from({ length: 13 }, (_, i): Ligne => [`1/${i + 3} + 1/${i + 3}`, `2/${i + 3}`, "On additionne les numérateurs. Le dénominateur ne change pas."]);

export const JEUX: Jeu[] = [
  { cle: "soustractions", modele: "calcul", titre: "Tour de calcul : les soustractions", matiere: "mathematique", notion: "calcul", annee: 4, lignes: [["100 − 37", "63", "100 − 37 = 63, car 63 + 37 = 100."], ["82 − 45", "37", "82 − 45 = 37, car 37 + 45 = 82."]] },
  { cle: "bingo-nombres", modele: "bingo", titre: "Bingo des nombres", matiere: "mathematique", notion: "calcul", annee: 4, contenu: { carte: [7, 11, 9, 16, 3, 14, 20, 5, 18, 12, 8, 25, 1, 30, 22, 6] }, lignes: [["12 − 5", "7"], ["20 − 9", "11"], ["15 − 6", "9"], ["30 − 14", "16"]] },
  { cle: "animaux", modele: "tri", titre: "Animaux d'ici : où vivent-ils ?", matiere: "sciences", annee: 4, contenu: { etals: ["Forêt", "Eau"] }, lignes: [["Orignal", "Forêt"], ["Béluga", "Eau"], ["Lynx", "Forêt"], ["Truite", "Eau"], ["Castor", "Eau"]] },
  { cle: "bingo-multi", modele: "bingo", titre: "Bingo des multiplications", matiere: "mathematique", notion: "calcul", annee: 4, contenu: { carte: [42, 24, 18, 56, 35, 64, 12, 30, 27, 48, 36, 20, 15, 72, 40, 9] }, lignes: [["7 × 6", "42"], ["8 × 3", "24"], ["6 × 3", "18"], ["8 × 7", "56"]] },
  { cle: "enquete-musee", modele: "enquete", titre: "L'enquête du musée", matiere: "logique", annee: 4, lignes: [["Son numéro est pair.", "Théo"], ["Son numéro est plus petit que 30.", "Théo"], ["La somme de ses deux chiffres est 9.", "Théo"]] },
  // Jeux de Mélanie.
  { cle: "eau", de: "melanie.gagnon", modele: "tri", titre: "Marché du tri : les états de l’eau", matiere: "sciences", annee: 4, notion: "sciences", minutes: 10, origine: "ia", cours: "eau", contenu: { etals: ["Solide", "Liquide", "Gaz"] }, lignes: EAU.map(([q, r]): Ligne => (q === "Buée" ? [q, r, "La buée vient de la vapeur.", ["Solide", "Liquide", "Gaz"], "Montrer une bouilloire et un miroir froid pendant 5 minutes."] : [q, r, undefined, ["Solide", "Liquide", "Gaz"]])) },
  { cle: "boreale-mots", de: "melanie.gagnon", modele: "mots", titre: "Forêt des mots : la forêt boréale", matiere: "francais", annee: 4, notion: "vocabulaire", minutes: 10, contenu: grille(MOTS_FORET, "boreale-mots"), lignes: MOTS_FORET },
  { cle: "fractions", de: "melanie.gagnon", modele: "calcul", titre: "Tour de calcul : fractions", matiere: "mathematique", annee: 4, notion: "fractions", minutes: 10, lignes: fractions },
  { cle: "trouver-mot", de: "melanie.gagnon", modele: "mots", titre: "Trouver le mot : les parties de l'arbre", matiere: "sciences", annee: 4, notion: "vocabulaire", contenu: grille(MOTS_ARBRE, "trouver-mot"), lignes: MOTS_ARBRE },
  { cle: "quiz-foret", de: "melanie.gagnon", modele: "quiz", titre: "Quiz : la forêt", matiere: "sciences", annee: 4, notion: "sciences", minutes: 20, lignes: QUIZ_FORET },
  { cle: "metiers", de: "melanie.gagnon", modele: "paires", titre: "Les métiers du chantier", matiere: "francais", annee: 4, lignes: [["maçon", "Il monte les murs"], ["plombier", "Il pose les tuyaux"], ["peintre", "Il colore les murs"], ["architecte", "Il dessine les plans"], ["menuisier", "Il travaille le bois"]] },
  // Bibliothèque et relecture.
  { cle: "biblio-foret", de: "julie.benoit", modele: "mots", titre: "Les mots de la forêt", matiere: "francais", annee: 4, contenu: grille(MOTS_FORET, "biblio-foret"), lignes: MOTS_FORET },
  { cle: "biblio-nf", de: "marc.tremblay", modele: "frise", titre: "La Nouvelle-France", matiere: "univers_social", annee: 4, lignes: [["Cartier à Gaspé", "1534"], ["Fondation de Québec", "1608"], ["Fondation de Trois-Rivières", "1634"], ["Fondation de Ville-Marie", "1642"]] },
  { cle: "biblio-mer", de: "sophie.roy.fleuve", modele: "trous", titre: "Lire un texte sur la mer", matiere: "francais", annee: 4, lignes: [["Le béluga vit dans l’estuaire du ______.", "Saint-Laurent"], ["Ce n’est pas un poisson, c’est un ______.", "mammifère"], ["Il remonte à la surface pour ______.", "respirer"]] },
  { cle: "relire-foret", de: "julie.benoit", modele: "mots", titre: "Les mots de la forêt", matiere: "francais", annee: 4, contenu: grille(MOTS_FORET, "relire-foret"), lignes: MOTS_FORET.map((l): Ligne => (l[1] === "MOUSSE" ? ["Je suis vert", "MOUSSE"] : l)) },
  { cle: "relire-provinces", de: "david.lavoie", modele: "quiz", titre: "Quiz : les provinces du Canada", matiere: "univers_social", annee: 5, lignes: [["Combien de provinces compte le Canada ?", "10", "Le Canada compte 10 provinces et 3 territoires.", ["8", "10", "13"]], ["Quelle est la capitale de l'Alberta ?", "Edmonton", "Edmonton est la capitale. Calgary est la plus grande ville.", ["Calgary", "Edmonton", "Red Deer"]], ["Quelle province est une île ?", "L'Île-du-Prince-Édouard", "L'Île-du-Prince-Édouard est entourée par la mer.", ["Le Manitoba", "La Saskatchewan", "L'Île-du-Prince-Édouard"]]] },
  { cle: "relire-homophones", de: "sophie.roy.fleuve", modele: "paires", titre: "Paires : les homophones", matiere: "francais", annee: 5, lignes: [["mer", "mère"], ["pain", "pin"], ["vert", "verre"], ["eau", "haut"]] },
  { cle: "relire-corps", de: "nadia.benali", modele: "cartes", titre: "Fiche : le corps humain", matiere: "sciences", annee: 5, origine: "import", lignes: [["Le cœur", "Il pousse le sang"], ["Les poumons", "Ils prennent l'air"], ["L'estomac", "Il digère les aliments"], ["Le cerveau", "Il commande le corps"]] },
  { cle: "relire-multiples", de: "emilie.nguyen", modele: "bingo", titre: "Bingo : les multiples", matiere: "mathematique", annee: 5, contenu: { carte: [21, 18, 25, 44, 10, 13, 26, 31, 38, 47, 52, 58, 61, 67, 73, 79] }, lignes: [["Un multiple de 7", "21"], ["Un multiple de 9", "18"], ["Un multiple de 25", "25"], ["Un multiple de 11", "44"]] },
  ...QUIZ_A_RELIRE.map(([sujet, matiere, lignes], i): Jeu => ({ cle: `relire-${i}`, de: `enseignant${i + 1}`, modele: "quiz", titre: `Quiz : ${sujet}`, matiere, annee: 4, lignes })),
];

export async function semerContenu(db: BaseDemo) {
  // AdminJeux : « Trouver le mot » en est à sa troisième version.
  await db.update(t.gameTemplateVersions).set({ status: "retiree" }).where(eq(t.gameTemplateVersions.id, versionModele("mots")));
  await ajouter(db, t.gameTemplateVersions, [
    { id: demoId("modele:mots:2"), templateSlug: "mots", version: 2, status: "retiree" as const, settings: { lettres: "3 à 6", mots: 8, diagonales: false, indice: true, voix: true }, publishedAt: le("2026-09-01") },
    { id: demoId("modele:mots:3"), templateSlug: "mots", version: 3, status: "en_service" as const, settings: { lettres: "4 à 8", mots: 8, diagonales: false, indice: true, voix: true }, publishedAt: le("2026-11-10") },
  ]);

  await ajouter(db, t.courses, COURS.map(([cle, de, title, subject, jour]) => ({ id: cours(cle), ownerId: u(de), title, subject, grade: 4, status: "pret" as const, createdAt: le(jour) })));
  await ajouter(db, t.courseSentences, COURS.flatMap(([cle, , , , , phrases]) => phrases.map((body, i) => ({ id: demoId(`phrase:${cle}:${i}`), courseId: cours(cle), position: i + 1, body }))));

  const phraseDe = (cle: string, n: number) => COURS.find((x) => x[0] === cle)![5][n]!;
  const lot = lignesJeux(JEUX, { jeu: j, version: jv, ligne: ligneJeu, modele: (m) => (m === "mots" ? demoId("modele:mots:3") : versionModele(m)) });
  await ajouter(db, t.games, lot.jeux.map((g, i) => ({ ...g, ownerId: JEUX[i]!.de ? u(JEUX[i]!.de) : null, courseId: JEUX[i]!.cours ? cours(JEUX[i]!.cours) : null })));
  await ajouter(db, t.gameVersions, lot.versions.map((v, i) => ({ ...v, validatedBy: u(JEUX[i]!.de ?? "emilie.nguyen") })));
  await ajouter(db, t.gameItems, lot.lignes.map((l) => {
    const source = l.gameVersionId === jv("eau") ? EAU[l.position - 1]![2] : null;
    return { ...l, byAi: source !== null, sentenceId: source === null ? null : demoId(`phrase:eau:${source}`), sourceText: source === null ? null : phraseDe("eau", source) };
  }));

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
