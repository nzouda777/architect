import { z } from "zod";
import { BORNES, CASES_BINGO, INDICE_MAX, sansAccents, type ModeleStudio } from "./modeles";
import { trouverMot } from "./grille";

// Le schéma de chaque type de jeu, tel qu'enregistré : `contenu` dans `game_versions`, `lignes` dans `game_items`.
// Le moteur de parties lit la base avec ces schémas : un contenu mal formé n'arrive jamais devant un élève.

const texte = (max: number) => z.string().trim().min(1).max(max);
const ligne = z.object({ prompt: texte(INDICE_MAX), answer: texte(INDICE_MAX), choices: z.array(texte(80)).optional(), explanation: texte(400).optional() });
const vide = z.object({});
const uniques = (l: readonly string[]) => new Set(l.map(sansAccents)).size === l.length;

/** Une grille de 12 cases de côté en loge douze (AdmRelecture, « 12 mots et leurs indices »). Le Studio s'arrête à huit. */
const MOTS_MAX = 12;

/** Nombre de lignes du modèle, réponses toutes différentes. */
const lignes = <S extends z.ZodType<{ prompt: string; answer: string }>>(modele: ModeleStudio, forme: S, max: number = BORNES[modele].max) =>
  z
    .array(forme)
    .min(BORNES[modele].min)
    .max(max)
    .refine((l) => uniques(l.map((x) => x.answer)), "Deux réponses sont pareilles");

export const SCHEMAS = {
  /** `prompt` : le mot. `answer` : ce qui va avec. */
  paires: z.object({ contenu: vide, lignes: lignes("paires", ligne).refine((l) => uniques(l.map((x) => x.prompt)), "Deux mots sont pareils") }),
  /** Trois choix, ou quatre au tableau (PrfDirect : un carton par forme), dont la bonne réponse, et une explication. Le Studio en écrit trois. */
  quiz: z.object({ contenu: vide, lignes: lignes("quiz", ligne.extend({ choices: z.array(texte(80)).min(3).max(4).refine(uniques), explanation: texte(400) }).refine((x) => x.choices.includes(x.answer), "La réponse n'est pas dans les choix")) }),
  /** `answer` : le mot en majuscules, avec ses accents. Le moteur mélange les lettres. */
  lettres: z.object({ contenu: vide, lignes: lignes("lettres", ligne.extend({ answer: z.string().regex(/^\p{Lu}{3,12}$/u) })) }),
  /** `carte` : seize cases, avec « Bonus » pour une case offerte. */
  bingo: z.object({ contenu: z.object({ carte: z.array(z.union([texte(24), z.number()])).length(CASES_BINGO) }), lignes: lignes("bingo", ligne) }),
  /** `grille` : les lettres à la suite, `colonnes` par rangée. Chaque mot s'y trouve, de gauche à droite ou de haut en bas. */
  mots: z
    .object({ contenu: z.object({ grille: z.string().regex(/^[A-Z]{16,196}$/), colonnes: z.int().min(4).max(14), bonus: z.array(z.string()).optional() }), lignes: lignes("mots", ligne.extend({ answer: z.string().regex(/^[A-Z]{3,10}$/) }), MOTS_MAX) })
    .refine((j) => j.contenu.grille.length % j.contenu.colonnes === 0 && j.lignes.every((l) => trouverMot(j.contenu, l.answer)), "Un mot manque dans la grille"),
  /** `prompt` : le recto. `answer` : le verso. */
  cartes: z.object({ contenu: vide, lignes: lignes("cartes", ligne) }),
  /** Comme `quiz`, mais deux calculs peuvent avoir le même résultat. Sans `choices`, le jeu écrit deux erreurs plausibles. */
  calcul: z.object({
    contenu: vide,
    lignes: z
      .array(ligne.extend({ choices: z.array(texte(80)).min(2).max(4).refine((l) => new Set(l).size === l.length).optional(), explanation: texte(400) }).refine((x) => !x.choices || x.choices.includes(x.answer), "La réponse n'est pas dans les choix"))
      .min(1)
      .max(20)
      .refine((l) => uniques(l.map((x) => x.prompt)), "Deux calculs sont pareils"),
  }),
  /** Étal : ce qui tient sur un tiers d'écran de téléphone. `prompt` : le produit. `answer` : le nom de son étal, un de `etals`. */
  tri: z
    .object({
      contenu: z.object({ etals: z.array(texte(24)).min(2).max(4).refine(uniques, "Deux étals sont pareils") }),
      lignes: z.array(ligne.extend({ prompt: texte(40) })).min(4).max(20).refine((l) => uniques(l.map((x) => x.prompt)), "Deux produits sont pareils"),
    })
    .refine((j) => j.lignes.every((l) => j.contenu.etals.includes(l.answer)), "Un étal n'existe pas"),
  /** `answer` : la phrase, mots séparés par une espace. `prompt` : les mêmes mots dans le désordre. Le moteur refait le mélange. */
  phrase: z.object({
    contenu: vide,
    lignes: z.array(ligne.extend({ answer: texte(INDICE_MAX).regex(/^\S+(?: \S+){2,13}$/, "De trois à quatorze mots") })).min(1).max(12).refine((l) => uniques(l.map((x) => x.answer)), "Deux phrases sont pareilles"),
  }),
} as const satisfies Record<ModeleStudio, z.ZodType> & Record<string, z.ZodType>;
