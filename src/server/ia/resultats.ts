import "server-only";
import { z } from "zod";
import { DOUTES, REFUS, TYPES, type TypeJeu } from "@/ecrans/ia/contrats";
import type { Commun, LigneIA } from "./controles";
import { nomProvince, type CodeProvince } from "./lieux";

// Ce qui est écrit dans `ai_jobs.result`, relu avec un schéma : une valeur abîmée se traite comme absente.

export const RESULTAT_ANALYSE = z.object({
  notions: z.array(z.object({ id: z.string(), titre: z.string(), phrase: z.number().int(), source: z.string(), garde: z.boolean() })),
  types: z.partialRecord(z.enum(TYPES), z.object({ fit: z.union([z.literal(0), z.literal(1), z.literal(2)]), raison: z.string() })),
  ecartees: z.array(z.number().int()),
  horsSujet: z.boolean(),
});
export type ResultatAnalyse = z.infer<typeof RESULTAT_ANALYSE>;

const ligne = z.object({
  id: z.string(),
  a: z.string(),
  b: z.string(),
  choix: z.array(z.string()).optional(),
  explication: z.string().optional(),
  phrase: z.number().int(),
  source: z.string(),
  garde: z.boolean(),
  validee: z.boolean(),
  reserve: z.boolean(),
  doute: z.enum(DOUTES).nullable(),
});
export const RESULTAT_JEU = z.object({ lignes: z.array(ligne), etals: z.array(z.string()), intrus: z.array(z.string()), suspects: z.array(z.string()), refus: z.array(z.enum(REFUS)), premiere: z.object({ proposees: z.number().int(), refusees: z.number().int() }).optional() });
export type ResultatJeu = z.infer<typeof RESULTAT_JEU>;

/** Forme des propositions de démonstration, écrites avant le moteur. */
const ANCIEN = z.object({ lignes: z.array(z.object({ texte: z.string(), reponse: z.string(), phrase: z.number().int() })) });
export const lignesVers = (type: TypeJeu, l: Omit<LigneIA, "garde" | "reserve">[], plus: Partial<Commun> = {}): ResultatJeu => ({
  lignes: l.map((x) => ({ ...x, garde: true, reserve: false })),
  etals: type === "tri" ? (plus.etals ?? [...new Set(l.map((x) => x.b))]) : [],
  intrus: plus.intrus ?? [],
  suspects: plus.suspects ?? [],
  refus: [],
});
export function lireJeu(type: TypeJeu, v: unknown, phrases: readonly string[]): ResultatJeu | null {
  const neuf = RESULTAT_JEU.safeParse(v);
  if (neuf.success) return neuf.data;
  const vieux = ANCIEN.safeParse(v);
  if (!vieux.success) return null;
  const l = vieux.data.lignes.flatMap((x, i) => (phrases[x.phrase - 1] ? [{ id: `l${i}`, a: x.texte, b: x.reponse.replace(/^[^:]{2,20} : /, ""), phrase: x.phrase, source: phrases[x.phrase - 1]!, validee: false, doute: null }] : []));
  return l.length ? lignesVers(type, l) : null;
}
export interface ItemJeu {
  prompt: string;
  answer: unknown;
  choices: string[] | null;
  explanation: string | null;
  source: string | null;
}
/** Un jeu déjà validé dont la proposition n'est plus là : ses lignes se relisent dans le jeu lui-même. */
export function jeuVersResultat(type: TypeJeu, items: readonly ItemJeu[], contenu: Record<string, unknown>, phrases: readonly string[]): ResultatJeu {
  const inverse = type === "mots" || type === "lettres" || type === "bingo";
  const liste = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const l = items.map((x, i) => {
    const r = typeof x.answer === "string" ? x.answer : String(x.answer ?? "");
    const rang = x.source ? phrases.indexOf(x.source) + 1 : 0;
    const [a, b] = type === "carte" ? [nomProvince(r as CodeProvince) ?? r, x.prompt] : inverse ? [r.toLocaleLowerCase("fr-CA"), x.prompt] : [x.prompt, r];
    return { id: `j${i}`, a, b, choix: x.choices ?? undefined, explication: x.explanation ?? undefined, phrase: rang, source: x.source ?? "", validee: true, doute: null };
  });
  return lignesVers(type, l, { etals: liste(contenu.etals), intrus: liste(contenu.intrus), suspects: contenu.suspects && typeof contenu.suspects === "object" ? Object.keys(contenu.suspects) : [] });
}
