import type { PropsJeu } from "@/ecrans/jeux/Jeu/Jeu";
import { JEUX } from "@/ecrans/jeux/Monde/demonstration";
import type { VueBingo } from "@/jeux/bingo/regles";
import type { VueCarte } from "@/jeux/carte/regles";
import type { VueCartes } from "@/jeux/cartes/regles";
import { SUSPECTS } from "@/jeux/enquete/indices";
import type { DepartEnquete } from "@/jeux/enquete/Plateau";
import type { VueEnquete } from "@/jeux/enquete/regles";
import type { DepartFrise } from "@/jeux/frise/Plateau";
import type { VueFrise } from "@/jeux/frise/regles";
import type { VueTrous } from "@/jeux/trous/regles";
import type { VueLettres } from "@/jeux/lettres/regles";
import type { VueMots } from "@/jeux/mots/regles";
import type { VuePaires } from "@/jeux/paires/regles";
import type { EtatPartie } from "@/jeux/partie";
import type { VuePhrase } from "@/jeux/phrase/regles";
import type { VueQuiz } from "@/jeux/quiz/regles";
import type { VueTri } from "@/jeux/tri/regles";

// Les maquettes des jeux : des parties en cours, telles que le serveur les rendrait.

const intro = (modele: string, titre: string) => ({ modele, titre, architect: true, matiere: "francais", minutes: null, enCours: true, defi: null });
const partie = (modele: string, titre: string, points: number, vue: unknown, plus: Partial<EtatPartie> = {}, plateau?: unknown): PropsJeu => ({
  lieu: { modele },
  intro: intro(modele, titre),
  depart: { partie: { etat: "en_cours", partie: "", modele, seq: 1, points, vue, retour: null, accueil: null, fin: null, ...plus }, plateau },
});
const question = (jeu: "calcul" | "phare", rang: number, etages: number): VueQuiz => {
  const { questions } = JEUX[jeu];
  return { rang, total: questions.length, etages, question: { texte: questions[rang]!.texte, choix: questions[rang]!.choix, eteints: [] } };
};
const { cartes } = JEUX.paires;
const [gagnees, ouvertes] = [[0, 5, 7, 1], [2]];
const mots = ["FEUILLE", "RACINE", "ARBRE", "SINGE", "LIANE"];

export const JeuCalcul = partie("calcul", "La tour de calcul", 30, question("calcul", 3, 3), { accueil: { cle: "question", valeurs: { rang: 4, total: 5 } } });
export const JeuPhare = partie("quiz", "Phare du savoir", 10, question("phare", 1, 1), { accueil: { cle: "question", valeurs: { rang: 2, total: 5 } } });
export const JeuTri = partie(
  "tri",
  "Marché du tri",
  50,
  { produit: "Brocoli", etals: [{ nom: "Fruits", produits: ["Pomme", "Bleuet"] }, { nom: "Légumes", produits: ["Carotte"] }, { nom: "Céréales", produits: ["Avoine", "Blé"] }] } satisfies VueTri,
  { accueil: { cle: "range" } },
);
export const JeuPaires = partie("paires", "Ferme des paires", 20, { cartes: cartes.map((c, i) => (gagnees.includes(i) || ouvertes.includes(i) ? c : null)), gagnees, ouvertes } satisfies VuePaires, { accueil: { cle: "cherche" } });
export const JeuPhrase = partie("phrase", "Pont des phrases", 0, { rang: 0, total: 3, mots: JEUX.phrase.phrases[0]!.mots } satisfies VuePhrase, {}, [1, 4, 3]);
export const JeuMots = partie("mots", "Forêt des mots", 15, {
  grille: JEUX.mots.grille,
  colonnes: 8,
  mots: mots.map((mot) => ({ mot, indice: null, lettres: mot.length, trouve: mot === "FEUILLE" })),
  bonus: 3,
  theme: [16, 17, 18, 19, 20, 21, 22],
  extra: [13, 22, 31],
  peutFinir: false,
} satisfies VueMots);
export const JeuIntro: PropsJeu = { lieu: { modele: "frise" }, intro: { modele: "frise", titre: "La gare du temps", architect: true, matiere: "histoire", minutes: 4, enCours: false, defi: null } };
export const JeuFin = partie("carte", "La baie des cartes", 55, null, { etat: "finie", fin: { max: 60, briques: 11, retenir: "le Canada compte 10 provinces et 3 territoires." } });

// L'archipel du savoir : les états de départ de reference/source/Arcade.dc.html.
const dit = (texte: string) => ({ accueil: { cle: "dit" as const, valeurs: { texte } } });

export const JeuLettres = partie("lettres", "L’atelier des lettres", 10, { fait: 1, total: 4, indice: "Il répare les tuyaux.", tuiles: [..."BLEPRMIO"], debut: "" } satisfies VueLettres, dit("Bravo pour maçon ! Au mot suivant."), [3, 1, 7]);
const CARTE = [42, 18, 56, 24, 35, 64, 12, 30, 27, 48, 36, 20, 15, 72, 40, 9].map(String);
export const JeuBingo = partie("bingo", "La fête du bingo", 30, { fait: 3, total: 6, boule: "6 × 3", sorties: ["42", "24", "25"], carte: CARTE.map((texte) => ({ texte, coche: ["42", "24"].includes(texte) })), reste: 2 } satisfies VueBingo, dit("5 × 5 = 25 : il n’était pas sur ta carte."));
export const JeuCartes = partie("cartes", "La serre des souvenirs", 20, { fait: 2, total: 5, recto: "squirrel", exemple: "The squirrel is fast.", verso: "écureuil", notes: ["trouve", "hesite"], suivi: true } satisfies VueCartes, { accueil: { cle: "souvenir" } });
export const JeuTrous = partie(
  "trous",
  "Le grand livre de la mer",
  20,
  {
    fait: 2,
    total: 5,
    phrases: [
      { avant: "Le béluga vit dans l’estuaire du ", apres: ".", mot: "Saint-Laurent" },
      { avant: "Ce n’est pas un poisson, c’est un ", apres: ".", mot: "mammifère" },
      { avant: "Il remonte à la surface pour ", apres: ".", mot: null },
      { avant: "Né gris, il devient ", apres: " à l’âge adulte.", mot: null },
      { avant: "On le surnomme « canari des mers », car il produit beaucoup de ", apres: ".", mot: null },
    ],
    banque: ["respirer", "sons", "Saint-Laurent", "écailles", "mammifère", "blanc"].map((mot) => ({ mot, place: ["Saint-Laurent", "mammifère"].includes(mot) })),
  } satisfies VueTrous,
  dit("Oui ! Le béluga allaite ses petits."),
);
const [conf, quebec, drapeau, montreal, train] = ["Naissance de la Confédération", "Fondation de Québec", "Nouveau drapeau du Canada", "Fondation de Montréal", "Fin du chemin de fer vers le Pacifique"];
export const JeuFrise = partie("frise", "La gare du temps", 0, { fait: 0, total: 5, evenements: [conf!, quebec!, drapeau!, montreal!, train!], wagons: [null, null, null, null, null] } satisfies VueFrise, dit("Où va la naissance de la Confédération ?"), { train: [quebec!, montreal!, null, null, null], choisi: conf! } satisfies DepartFrise);
export const JeuGeo = partie("carte", "La baie des cartes", 25, { fait: 3, total: 6, cible: "Alberta", indice: "Entre les Rocheuses et la Saskatchewan.", trouves: ["BC", "QC", "NU"], petits: false } satisfies VueCarte, { accueil: { cle: "lieuPas", valeurs: { lieu: "le Manitoba", vers: "ouest" } } }, { faux: "MB" });
export const JeuEnquete = partie(
  "enquete",
  "Le musée des énigmes",
  0,
  { fait: 2, total: 4, indices: ["Son numéro est un multiple de 3.", "Son numéro est pair.", null, null], suspects: Object.entries(SUSPECTS).map(([nom, numero]) => ({ nom, numero })) } satisfies VueEnquete,
  dit("Samuel dit que le numéro est pair."),
  { equipe: ["Toi (Naomi)", "Samuel", "Aïcha", "Félix"], ecartes: ["Inès", "Hugo"] } satisfies DepartEnquete,
);
