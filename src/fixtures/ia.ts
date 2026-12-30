// États des maquettes du moteur IA. Pour /ref seulement.
import { TYPES, type CarteCours, type CoursVue, type LigneVue, type TypeJeu, type TypeVue } from "@/ecrans/ia/contrats";
import type { MoteurVue } from "@/ecrans/ia/MoteurIA/MoteurIA";
import type { ReglagesVue } from "@/ecrans/ia/MoteurIA/Reglages";
import type { StudioIAVue } from "@/ecrans/ia/StudioIA/StudioIA";

const PHRASES = ["L’eau existe sous trois états : solide, liquide et gazeux.", "Quand il fait très froid, l’eau liquide gèle et devient de la glace.", "Chauffée, l’eau se transforme en vapeur, un gaz invisible.", "La pluie est liquide ; la neige et la grêle sont solides."];
const BOREALE = ["La forêt boréale traverse le Canada d’est en ouest.", "Ses arbres sont surtout des conifères, comme l’épinette et le sapin.", "L’orignal et le lynx y vivent toute l’année.", "En automne, le mélèze perd ses aiguilles."];
const ETALS = ["Solide", "Liquide", "Gaz"];
type Brut = [a: string, b: string, phrase: number, choix?: string[]];
const MOTS: Brut[] = [["glace", "De l’eau gelée", 2], ["vapeur", "De l’eau devenue un gaz", 3], ["pluie", "De l’eau liquide qui tombe", 4], ["neige", "Des flocons solides", 4], ["grêle", "Des billes de glace", 4]];
const TRI: Brut[] = [["Glace", "Solide", 2], ["Pluie", "Liquide", 4], ["Vapeur", "Gaz", 3], ["Neige", "Solide", 4], ["Grêle", "Solide", 4]];
const QUIZ: Brut[] = [
  ["Que devient l’eau quand elle gèle ?", "De la glace", 2, ["De la glace", "De la vapeur", "De la pluie"]],
  ["Combien d’états l’eau a-t-elle ?", "Trois", 1, ["Deux", "Trois", "Cinq"]],
  ["Dans quel état est la pluie ?", "Liquide", 4, ["Solide", "Gazeux", "Liquide"]],
  ["La vapeur est-elle visible ?", "Non", 3, ["Non", "Oui", "La nuit"]],
];
const CONTENU: Record<TypeJeu, Brut[]> = {
  mots: MOTS,
  quiz: QUIZ,
  paires: MOTS,
  tri: TRI,
  phrase: PHRASES.map((p, i) => [p, "", i + 1]),
  lettres: MOTS,
  bingo: MOTS,
  cartes: MOTS,
  trous: MOTS.map(([mot, , p]) => [PHRASES[p - 1]!.replace(mot, "______"), mot, p]),
  frise: [],
  carte: [],
  enquete: [["Je suis solide.", "Neige", 4], ["Je suis faite d’eau.", "Neige", 1], ["Je ne suis ni la glace ni la grêle.", "Neige", 4]],
};
const TRES: readonly TypeJeu[] = ["tri", "quiz", "trous"];
const lignes = (type: TypeJeu, l: Brut[]): LigneVue[] => l.map(([a, b, phrase, choix], i) => ({ id: `${type}-${i}`, a, b, choix, phrase, source: PHRASES[phrase - 1] ?? "", garde: true, validee: false, doute: null }));
const type = (x: TypeJeu, valides: readonly TypeJeu[]): TypeVue => {
  const tout = CONTENU[x];
  const base = Math.min(tout.length, x === "phrase" || x === "trous" ? 3 : 4);
  return { type: x, fit: tout.length < 3 ? 0 : TRES.includes(x) ? 2 : 1, raison: "", etat: valides.includes(x) ? "valide" : tout.length ? "pret" : "a_preparer", tache: null, jeu: null, lignes: lignes(x, tout.slice(0, base)), reserve: tout.length - base, refusees: 0, etals: x === "tri" ? ETALS : [], erreur: null };
};
const eau = (valides: readonly TypeJeu[], par: string | null): CoursVue => ({ id: "eau", titre: "Les états de l’eau", matiere: "sciences", annee: 4, par, modifiable: true, phrases: PHRASES, ecartees: [], horsSujet: false, etat: "pret", erreur: null, notions: [], types: TYPES.map((x) => type(x, valides)), donne: null, envoye: false });
const carte = (id: string, titre: string, matiere: string, par: string, valides: number): CarteCours => ({ id, titre, matiere, annee: 4, par, valides, donne: null, envoye: false });
const CARTES = [carte("eau", "Les états de l’eau", "sciences", "Mélanie Gagnon", 2), carte("nf", "La Nouvelle-France", "univers_social", "David Lavoie", 0), carte("fr", "Les fractions", "mathematique", "Sophie Roy", 0)];
const classe = { id: "4e-a", nom: "4e A", annee: 4 };
const ia = { ouverte: true, essai: false } as const;

export const DEPART = { titre: "La forêt boréale", texte: BOREALE.join("\n"), annee: 4 };
export const QUOTA = { max: 5, utilises: 3, repart: "1er janvier", gratuit: true };
export const enseignant = (ajout: boolean): MoteurVue => ({ cartes: [{ ...CARTES[0]!, par: null, valides: 1 }], cours: ajout ? null : eau(["quiz"], null), type: "tri", ia, classe });
export const equipe = (ajout: boolean): MoteurVue => ({ cartes: CARTES, cours: ajout ? null : eau(["quiz", "trous"], "Mélanie Gagnon"), type: "tri", ia, classe: null });
export const REGLAGES: ReglagesVue = { liberte: "fidele", programme: "QC", quotaGratuit: 5, quotaPro: 60, alerte: 80, budgetCents: 5000, photos: true };
export const QUALITE: { type: TypeJeu; pourcent: number }[] = [["paires", 94], ["lettres", 93], ["mots", 92], ["cartes", 91], ["tri", 88], ["bingo", 87], ["phrase", 86], ["quiz", 82], ["trous", 80], ["carte", 77], ["frise", 69], ["enquete", 61]].map(([x, pourcent]) => ({ type: x as TypeJeu, pourcent: pourcent as number }));

// ---------------------------------------------------------------- StudioIA, IAJeux, IARelecture

const TEXTE = "L’eau existe sous trois états : solide, liquide et gazeux.\n\nQuand il fait très froid, l’eau liquide gèle et devient de la glace. Chauffée, l’eau se transforme en vapeur, un gaz invisible.\n\nDans la nature, la pluie est liquide ; la neige et la grêle sont solides.";
const PROPOSES: [TypeJeu, 0 | 1 | 2, string][] = [
  ["tri", 2, "Le cours classe l’eau en trois catégories."],
  ["quiz", 2, "Quatre notions se vérifient par une question."],
  ["paires", 1, "Associe chaque changement à sa définition."],
  ["phrase", 1, "Fait reconstruire la phrase à retenir."],
  ["mots", 1, "Révise le vocabulaire : glace, vapeur, neige."],
  ["lettres", 1, "Fait écrire solide, vapeur et neige sans faute."],
  ["bingo", 1, "Toute la classe révise les mots en même temps."],
  ["cartes", 1, "Cinq mots à revoir au bon moment."],
  ["trous", 2, "Chaque phrase du cours a un mot important."],
  ["enquete", 1, "Quatre indices mènent à un état de l’eau."],
  ["frise", 0, "Le cours ne contient pas de date."],
  ["carte", 0, "Le cours ne nomme aucun lieu."],
];
const RELIRE: [string, string, boolean][] = [["Glaçon", "Solide", true], ["Pluie", "Liquide", true], ["Vapeur d’eau", "Gaz", false], ["Grêle", "Solide", false], ["Rivière", "Liquide", false], ["Neige", "Solide", false]];
const NOTIONS: [string, string][] = [["Les trois états de l’eau", PHRASES[0]!], ["La solidification", PHRASES[1]!], ["L’évaporation", PHRASES[2]!], ["Des exemples dans la nature", "La pluie est liquide ; la neige et la grêle sont solides."]];
export const STUDIO: StudioIAVue = {
  cours: {
    ...eau([], null),
    titre: "Les états de l'eau",
    notions: NOTIONS.map(([titre, source], i) => ({ id: `n${i}`, titre, source, garde: true })),
    types: PROPOSES.map(([x, fit, raison]) => ({ ...type(x, []), fit, raison, ...(x === "tri" ? { lignes: RELIRE.map(([a, b, validee], i) => ({ id: `r${i}`, a, b, phrase: 1, source: PHRASES[0]!, garde: true, validee, doute: null })) } : {}) })),
  },
  texte: TEXTE,
  type: "tri",
  ia,
  classes: [classe, { id: "4e-b", nom: "4e B", annee: 4 }],
  lecons: [],
};
