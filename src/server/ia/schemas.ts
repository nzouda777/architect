import "server-only";
import { z } from "zod";
import { BORNES_IA, TEXTE_LIGNE_MAX, TYPES, type TypeJeu } from "@/ecrans/ia/contrats";
import { INDICE_MAX, sansAccents, type ContenuJeu } from "@/jeux/contenu/modeles";
import { SCHEMAS } from "@/jeux/contenu/schemas";
import { MATIERES } from "@/server/db/schema/outils";
import { PROVINCES } from "./lieux";
import { TROU } from "./mots";

// Deux familles de schémas : ce que le modèle a le droit de répondre, et ce qui entre en base.
// Le modèle ne remplit que ces champs. Tout le reste est jeté, puis chaque ligne passe par `controles.ts`.

const court = (max: number) => z.string().max(max);
const phrase = z.number().int().describe("Numéro de la phrase du cours qui prouve cette ligne");
const citation = court(700).describe("Copie exacte, mot pour mot, de cette phrase ou d'un morceau de cette phrase");

export const SORTIE_ANALYSE = z.object({
  utilisable: z.boolean().describe("Faux si le texte n'est pas une leçon pour l'école primaire"),
  matiere: z.enum(MATIERES),
  notions: z.array(z.object({ titre: court(80), phrase, citation })).max(8),
  types: z.array(z.object({ type: z.enum(TYPES), note: z.enum(["tres_adapte", "adapte", "informations_manquantes"]), raison: court(200) })).max(12),
});
export type SortieAnalyse = z.infer<typeof SORTIE_ANALYSE>;

const ligne = z.object({ a: court(400), b: court(400), choix: z.array(court(160)).max(6).nullable(), explication: court(600).nullable(), phrase, citation });
export type LigneBrute = z.infer<typeof ligne>;
/** `etals` : tri. `intrus` : trous. `suspects` : enquête. */
export const SORTIE_JEU = z.object({ lignes: z.array(ligne).max(24), etals: z.array(court(60)).max(4), intrus: z.array(court(60)).max(4), suspects: z.array(court(60)).max(8) });
export type SortieJeu = z.infer<typeof SORTIE_JEU>;

// ---------------------------------------------------------------- Ce qui entre en base

const texte = (max: number) => z.string().trim().min(1).max(max);
const cle = (s: string) => sansAccents(s).replace(/\s+/g, " ");
const uniques = (l: readonly string[]) => new Set(l.map(cle)).size === l.length;
const base = z.object({ prompt: texte(TEXTE_LIGNE_MAX), answer: texte(INDICE_MAX), choices: z.array(z.string()).optional(), explanation: texte(400).optional() });
const lignes = <S extends z.ZodType>(t: TypeJeu, forme: S) => z.array(forme).min(BORNES_IA[t].min).max(BORNES_IA[t].max);

const AUTRES = {
  tri: z
    .object({ contenu: z.object({ etals: z.array(texte(40)).min(2).max(3).refine(uniques) }), lignes: lignes("tri", base) })
    .refine((j) => j.lignes.every((l) => j.contenu.etals.includes(l.answer)), "Un étal manque")
    .refine((j) => j.contenu.etals.every((e) => j.lignes.some((l) => l.answer === e)), "Un étal est vide")
    .refine((j) => uniques(j.lignes.map((l) => l.prompt)), "Un élément revient deux fois"),
  phrase: z.object({ contenu: z.object({}), lignes: lignes("phrase", base) }).refine(
    (j) => j.lignes.every((l) => l.answer.split(" ").length >= 3 && l.answer.split(" ").length <= 14 && l.prompt.split(" ").sort().join(" ") === l.answer.split(" ").sort().join(" ")),
    "Les mots ne redonnent pas la phrase",
  ),
  trous: z
    .object({ contenu: z.object({ intrus: z.array(texte(40)).max(3) }), lignes: lignes("trous", base) })
    .refine((j) => j.lignes.every((l) => l.prompt.split(TROU).length === 2), "Une phrase sans trou")
    .refine((j) => uniques([...j.lignes.map((l) => l.answer), ...j.contenu.intrus]), "Deux étiquettes pareilles"),
  frise: z
    .object({ contenu: z.object({}), lignes: lignes("frise", base.extend({ answer: z.string().regex(/^\d{3,4}$/) })) })
    .refine((j) => uniques(j.lignes.map((l) => l.answer)), "Deux événements la même année")
    .refine((j) => uniques(j.lignes.map((l) => l.prompt)), "Un événement revient deux fois"),
  carte: z
    .object({ contenu: z.object({}), lignes: lignes("carte", base.extend({ answer: z.enum(Object.keys(PROVINCES) as [string, ...string[]]) })) })
    .refine((j) => uniques(j.lignes.map((l) => l.answer)), "Un lieu revient deux fois"),
  enquete: z
    .object({ contenu: z.object({ suspects: z.record(texte(40), z.int().min(1).max(99)) }), lignes: lignes("enquete", base) })
    .refine((j) => new Set(j.lignes.map((l) => l.answer)).size === 1 && j.lignes[0]!.answer in j.contenu.suspects, "Une seule solution")
    .refine((j) => Object.keys(j.contenu.suspects).length >= 3, "Trop peu de suspects"),
} as const satisfies Partial<Record<TypeJeu, z.ZodType>>;

const TOUS: Record<TypeJeu, z.ZodType> = { ...AUTRES, paires: SCHEMAS.paires, quiz: SCHEMAS.quiz, lettres: SCHEMAS.lettres, bingo: SCHEMAS.bingo, mots: SCHEMAS.mots, cartes: SCHEMAS.cartes };
/** Le schéma exact du jeu, dernière porte avant la base. `null` : le contenu n'entre pas. */
export function verifierJeu(type: TypeJeu, jeu: ContenuJeu): ContenuJeu | null {
  // Un jeu accepté ici doit s'ouvrir devant l'élève : le schéma du moteur a le dernier mot quand il existe.
  const moteur: z.ZodType | undefined = type in SCHEMAS ? SCHEMAS[type as keyof typeof SCHEMAS] : undefined;
  if (moteur && !moteur.safeParse(jeu).success) return null;
  const r = TOUS[type].safeParse(jeu);
  return r.success ? (r.data as ContenuJeu) : null;
}
