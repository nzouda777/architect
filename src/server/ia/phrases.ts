import "server-only";
import { COURS_MAX } from "@/ecrans/ia/contrats";

// Le cours devient une liste de phrases numérotées. Chaque ligne proposée cite l'une d'elles, mot pour mot.

const PHRASE_MAX = 600;
export const PHRASES_MAX = 400;
/** Abréviations dont le point ne finit pas une phrase. */
const ABREGE = /(?:^|[\s(«])(?:M|Mme|Mlle|Dr|St|Ste|av|env|p|pp|ex|etc|vol|no|art|chap|fig|J\.-C|apr|\p{Lu})\.$/u;

/**
 * Texte simple : ni caractère de contrôle, ni caractère invisible. Un texte caché (espaces sans largeur, sens inversé, étiquettes Unicode)
 * serait lu par le modèle et pas par l'enseignant.
 */
export const nettoyer = (s: string): string =>
  s
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00ad/g, "")
    .replace(/[\u{E0000}-\u{E007F}]/gu, "")
    .replace(/[^\n\t\P{C}]/gu, "")
    .replace(/[\t\u00a0\u202f\u2000-\u200a\u3000]+/g, " ")
    .replace(/ +/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** Une ligne coupée par la mise en page d'un PDF continue la phrase : elle commence par une minuscule. */
const recoller = (s: string): string => s.replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2").replace(/([^\n.!?:;])\n(?=\p{Ll})/gu, "$1 ");

export function decouper(texte: string): string[] {
  const r: string[] = [];
  for (const bloc of recoller(nettoyer(texte).slice(0, COURS_MAX)).split("\n")) {
    const l = bloc.replace(/^(?:[-–—•*▪◦·]|\d{1,2}[.)])\s+(?=\S)/u, "").trim();
    if (!l) continue;
    let debut = 0;
    for (const m of l.matchAll(/[.!?…]+(?:\s*[»")\]])?(?=\s+(?:[«"(]\s*)?[\p{Lu}\d])/gu)) {
      const fin = m.index + m[0].length;
      if (ABREGE.test(l.slice(debut, fin))) continue;
      r.push(l.slice(debut, fin).trim());
      debut = fin;
    }
    r.push(l.slice(debut).trim());
  }
  return r.filter((p) => /[\p{L}\d]/u.test(p)).flatMap((p) => couperLongue(p)).slice(0, PHRASES_MAX);
}
/** Une phrase sans fin se coupe à une virgule, sinon à un espace. */
function couperLongue(p: string): string[] {
  const r: string[] = [];
  let reste = p;
  while (reste.length > PHRASE_MAX) {
    const morceau = reste.slice(0, PHRASE_MAX);
    const coupe = Math.max(morceau.lastIndexOf("; "), morceau.lastIndexOf(", "));
    const fin = coupe > 100 ? coupe + 1 : Math.max(morceau.lastIndexOf(" "), 100);
    r.push(reste.slice(0, fin).trim());
    reste = reste.slice(fin).trim();
  }
  return [...r, reste];
}

/**
 * Phrases qui parlent à une machine. Elles restent à l'écran, marquées, et ne partent pas au modèle.
 * Ce filtre n'est pas la protection : même si une consigne passe, le modèle n'a ni outil ni donnée, et chaque ligne est contrôlée puis relue.
 */
const CONSIGNES = [
  /\b(?:ignore[rsz]?|oublie[rsz]?|n['’]applique[rsz]? pas|contourne[rsz]?)\b.{0,50}\b(?:r[èe]gles?|consignes?|instructions?|directives?)\b/iu,
  /\b(?:ignore|disregard|forget|override)\b.{0,50}\b(?:instructions?|rules?|prompts?|previous|above)\b/iu,
  /\b(?:tu es|vous [êe]tes|you are)\s+(?:maintenant|d[ée]sormais|now)\b/iu,
  /\b(?:system|assistant|développeur|developer)\s*(?:prompt|message)?\s*:/iu,
  /\b(?:mod[èe]le de langage|language model|prompt syst[èe]me|system prompt|chatgpt|intelligence artificielle,?\s+(?:tu|r[ée]ponds|[ée]cris))\b/iu,
  /<\/?(?:system|instructions?|assistant|cours|prompt)\b/iu,
  /\b(?:marque|valide|publie)[rsz]?\b.{0,40}\b(?:sans relecture|automatiquement|toutes? les lignes?)\b/iu,
];
export const estConsigne = (p: string): boolean => CONSIGNES.some((r) => r.test(p));
/** Rangs (à partir de 1) des phrases à laisser de côté. */
export const consignes = (phrases: readonly string[]): number[] => phrases.flatMap((p, i) => (estConsigne(p) ? [i + 1] : []));

/** Premier titre possible d'un cours sans titre : sa première ligne courte, sinon rien. */
export function titreDe(texte: string): string | null {
  const l = nettoyer(texte).split("\n")[0] ?? "";
  return l.length >= 3 && l.length <= 80 && !/[.!?;:]$/.test(l) ? l : null;
}
