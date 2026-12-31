import { z } from "zod";
import { BONUS, BORNES, CASES_BINGO, INDICE_MAX, sansAccents, type ModeleStudio } from "./modeles";
import { trouverMot } from "./grille";
import { CODES } from "../carte/lieux";
import { solutionUnique, SUSPECTS } from "../enquete/indices";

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
  /** `carte` : seize cases, avec « Bonus » pour une case offerte. Une boule peut manquer sur la carte, mais une rangée au moins doit se remplir. */
  bingo: z
    .object({ contenu: z.object({ carte: z.array(z.union([texte(24), z.number()])).length(CASES_BINGO) }), lignes: lignes("bingo", ligne) })
    .refine((j) => {
      const sorties = new Set([BONUS, ...j.lignes.map((l) => l.answer)]);
      return [0, 4, 8, 12].some((r) => j.contenu.carte.slice(r, r + 4).every((c) => sorties.has(String(c))));
    }, "Aucune rangée ne peut se remplir"),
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
      contenu: z.object({ etals: z.array(texte(40)).min(2).max(4).refine(uniques, "Deux étals sont pareils") }),
      lignes: z.array(ligne.extend({ prompt: texte(60) })).min(4).max(20).refine((l) => uniques(l.map((x) => x.prompt)), "Deux produits sont pareils"),
    })
    .refine((j) => j.lignes.every((l) => j.contenu.etals.includes(l.answer)), "Un étal n'existe pas"),
  /** `answer` : la phrase, mots séparés par une espace. `prompt` : les mêmes mots dans le désordre. Le moteur refait le mélange. */
  phrase: z.object({
    contenu: vide,
    lignes: z.array(ligne.extend({ answer: texte(INDICE_MAX).regex(/^\S+(?: \S+){2,13}$/, "De trois à quatorze mots") })).min(1).max(12).refine((l) => uniques(l.map((x) => x.answer)), "Deux phrases sont pareilles"),
  }),
  /** `prompt` : la phrase, avec un seul trou (`______`). `answer` : le mot du trou. `intrus` : des mots en trop dans la banque. */
  trous: z
    .object({
      contenu: z.object({ intrus: z.array(texte(40)).max(6).optional() }),
      lignes: z.array(ligne.extend({ prompt: texte(INDICE_MAX).refine((s) => s.split(/_{3,}/).length === 2, "Un trou par phrase"), answer: texte(40) })).min(3).max(8),
    })
    .refine((j) => uniques([...j.lignes.map((l) => l.answer), ...(j.contenu.intrus ?? [])]), "Deux mots de la banque sont pareils"),
  /** Dans l'ordre, du plus ancien au plus récent. `prompt` : l'événement. `answer` : sa date, ou le numéro de l'étape. */
  frise: z.object({
    contenu: vide,
    lignes: z
      .array(ligne.extend({ prompt: texte(120), answer: texte(24) }))
      .min(4)
      .max(6)
      .refine((l) => uniques(l.map((x) => x.prompt)), "Deux événements sont pareils")
      .refine((l) => uniques(l.map((x) => x.answer)), "Deux événements ont la même date : l'ordre n'est pas sûr")
      .refine((l) => !l.every((x) => /^-?\d+$/.test(x.answer)) || l.every((x, i) => i === 0 || Number(l[i - 1]!.answer) < Number(x.answer)), "Les événements ne sont pas dans l'ordre"),
  }),
  /** `prompt` : l'indice. `answer` : le code du lieu, un des treize de `src/jeux/carte/lieux.ts`. */
  carte: z.object({ contenu: vide, lignes: z.array(ligne.extend({ answer: z.enum(CODES) })).min(4).max(8).refine((l) => uniques(l.map((x) => x.answer)), "Deux fois le même lieu") }),
  /** `prompt` : un indice. `answer` : la même personne partout. `suspects` : le nombre de chacun, dont parlent les indices, ou son simple rang (1, 2, 3…) quand ils n'en parlent pas. Sans eux, ceux de la maquette. */
  enquete: z
    .object({
      contenu: z.object({ suspects: z.record(texte(40), z.int().min(0).max(999)).refine((s) => Object.keys(s).length >= 3 && Object.keys(s).length <= 6 && new Set(Object.values(s)).size === Object.keys(s).length, "De trois à six suspects, chacun son nombre").default({ ...SUSPECTS }) }),
      lignes: z.array(ligne).min(3).max(4).refine((l) => uniques(l.map((x) => x.prompt)), "Deux indices sont pareils").refine((l) => new Set(l.map((x) => x.answer)).size === 1, "Une seule solution"),
    })
    .refine((j) => solutionUnique(j.contenu.suspects, j.lignes.map((l) => l.prompt), j.lignes[0]?.answer ?? ""), "Les indices ne mènent pas à une seule personne"),
} as const satisfies Record<ModeleStudio, z.ZodType> & Record<string, z.ZodType>;
