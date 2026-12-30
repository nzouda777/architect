import "server-only";
import { BORNES_IA, TYPES, type TypeJeu } from "@/ecrans/ia/contrats";
import { sansAccents } from "@/jeux/contenu/modeles";
import { impossible, motsMax, type Contexte } from "./controles";
import { nombreDeLignes, type DemandeJeu } from "./consignes";
import { nomProvince, provincesDans } from "./lieux";
import { compterMot, estVide, memeMot, motsPleins, racine, TROU, trouer } from "./mots";
import type { LigneBrute, SortieAnalyse, SortieJeu } from "./schemas";

// Le faux modèle : des règles simples et toujours la même réponse pour le même cours. Aucun réseau, aucun coût.
// Il fait marcher tout le parcours sans clé, sur un ordinateur de développement. Il ne comprend rien : il ne dit rien de la qualité d'un vrai modèle.
// Il recopie le cours et y perce des trous. Quand ça ne suffit pas, il rend moins de lignes, comme on le demande au vrai modèle.

interface Phrase {
  n: number;
  t: string;
}
const utiles = (ctx: Contexte): Phrase[] => ctx.phrases.flatMap((t, i) => (ctx.ecartees.includes(i + 1) ? [] : [{ n: i + 1, t }]));
const sansPoint = (s: string) => s.replace(/[\s.!?…;:,]+$/, "");

/** Un mot précédé d'un article a des chances d'être un nom. Les mots longs seuls passent ensuite. */
const NOM = /(?<!\p{L})(?:l['’]|d['’]|(?:le|la|les|un|une|des|du|de|ses|son|sa|ce|cette|au|aux)\s+)([\p{L}]{3,12})(?![\p{L}-])/giu;
interface Vocabulaire extends Phrase {
  mot: string;
}
function vocabulaire(l: readonly Phrase[]): Vocabulaire[] {
  const r: Vocabulaire[] = [];
  const ajouter = (mot: string, p: Phrase) => {
    if (estVide(mot) || compterMot(p.t, mot) !== 1 || r.some((x) => memeMot(x.mot, mot))) return;
    r.push({ ...p, mot });
  };
  for (const p of l) for (const m of p.t.matchAll(NOM)) ajouter(m[1]!, p);
  for (const p of l) for (const m of p.t.matchAll(/(?<![\p{L}-])\p{L}{5,12}(?![\p{L}-])/gu)) ajouter(m[0], p);
  // Un mot par phrase d'abord : deux trous dans la même phrase se donnent la réponse.
  const premiers = l.flatMap((p) => r.find((x) => x.n === p.n) ?? []);
  return [...premiers, ...r.filter((x) => !premiers.includes(x))];
}
/** « Alberta » garde sa majuscule ; un mot du début de la phrase la perd. */
const forme = (v: Vocabulaire): string => (v.t.startsWith(v.mot) ? v.mot.toLowerCase() : v.mot);
const lisibles = (ctx: Contexte) => utiles(ctx).filter((p) => p.t.split(/\s+/).length <= motsMax(ctx.annee) && p.t.length <= 150 && p.t.split(/\s+/).length >= 4);
const brute = (p: Phrase, a: string, b: string, plus: Partial<LigneBrute> = {}): LigneBrute => ({ a, b, choix: null, explication: null, phrase: p.n, citation: p.t, ...plus });
const vide = (lignes: LigneBrute[] = [], plus: Partial<SortieJeu> = {}): SortieJeu => ({ lignes, etals: [], intrus: [], suspects: [], ...plus });

/** « La glace est de l'eau gelée. » : un mot et sa définition, tels qu'écrits. */
function definitions(l: readonly Phrase[]) {
  return l.flatMap((p) => {
    const m = /^(?:l['’]|(?:le|la|les|un|une)\s+)?([\p{L}-]{3,30}(?:\s\p{L}{3,20})?)\s+(?:est|sont|désigne|représente|indique|signifie|veut dire)\s+(.{8,110})$/iu.exec(sansPoint(p.t));
    return m && !m[1]!.split(" ").some(estVide) ? [{ ...p, mot: m[1]!, sens: m[2]! }] : [];
  });
}
/** « 7 × 8 = 56 » : un calcul écrit dans le cours. */
const calculs = (l: readonly Phrase[]) => l.flatMap((p) => [...p.t.matchAll(/(\d+(?:\s*[+−×÷-]\s*\d+)+)\s*=\s*(\d+)/gu)].map((m) => ({ ...p, calcul: m[1]!.trim(), resultat: m[2]! })));
/** « La neige et la grêle sont solides » : des éléments rangés sous un même mot. */
function categories(l: readonly Phrase[]) {
  const r: (Phrase & { element: string; etal: string })[] = [];
  for (const p of l)
    for (const morceau of sansPoint(p.t).split(/\s*[;:]\s*/)) {
      const m = /^(.{3,90}?)\s+(?:est|sont)\s+(?:(?:un|une|des|de la|du)\s+)?(\p{L}{3,20})$/iu.exec(morceau);
      if (!m) continue;
      for (const x of m[1]!.split(/\s*,\s*|\s+et\s+/)) {
        const element = x.replace(/^(?:l['’]|(?:le|la|les|un|une|des)\s+)/iu, "").trim();
        if (/^[\p{L} '’-]{2,40}$/u.test(element) && !r.some((y) => memeMot(y.element, element))) r.push({ ...p, element, etal: m[2]!.toLowerCase() });
      }
    }
  const groupes: string[] = [];
  for (const x of r) if (!groupes.some((g) => racine(g) === racine(x.etal))) groupes.push(x.etal);
  const nombre = (g: string) => r.filter((x) => racine(x.etal) === racine(g)).length;
  const etals = groupes.sort((a, b) => nombre(b) - nombre(a)).slice(0, 3);
  return { etals: etals.map((e) => e.charAt(0).toUpperCase() + e.slice(1)), elements: r.flatMap((x) => { const i = etals.findIndex((e) => racine(e) === racine(x.etal)); return i < 0 ? [] : [{ ...x, rang: i }]; }) };
}
const dates = (l: readonly Phrase[]) =>
  l.flatMap((p) => {
    const m = /^(?:en|vers)\s+(\d{3,4}),\s+(.{6,110})$/iu.exec(sansPoint(p.t));
    return m ? [{ ...p, date: m[1]!, fait: m[2]!.charAt(0).toUpperCase() + m[2]!.slice(1) }] : [];
  });

export function jeuFaux(d: DemandeJeu, ctx: Contexte): SortieJeu {
  const n = nombreDeLignes(d);
  const l = utiles(ctx);
  const courtes = lisibles(ctx);
  const voc = vocabulaire(courtes);
  const indices = (min: number, max: number) => voc.filter((v) => v.mot.length >= min && v.mot.length <= max).slice(0, n).map((v) => brute(v, forme(v), trouer(v.t, v.mot)));
  switch (d.type) {
    case "mots":
      return vide(indices(3, 10));
    case "lettres":
      return vide(indices(4, 12));
    case "bingo": {
      const c = calculs(l);
      return vide((c.length >= 4 ? c.map((x) => brute(x, x.resultat, x.calcul)) : indices(3, 12)).slice(0, n));
    }
    case "paires":
    case "cartes": {
      const c = d.type === "cartes" ? calculs(l).map((x) => brute(x, x.calcul, x.resultat)) : [];
      const def = definitions(courtes).map((x) => brute(x, x.mot, x.sens));
      const reste = voc.filter((v) => !def.some((y) => y.phrase === v.n)).map((v) => brute(v, forme(v), trouer(v.t, v.mot)));
      return vide([...c, ...def, ...reste].slice(0, n));
    }
    case "quiz": {
      const c = calculs(l);
      const q = c.map((x) => {
        const v = Number(x.resultat);
        return brute(x, `Combien font ${x.calcul} ?`, x.resultat, { choix: [x.resultat, String(v + 1), String(v > 10 ? v - 10 : v + 10)], explication: `${x.calcul} = ${x.resultat}` });
      });
      const t = voc.filter((v) => !q.some((y) => y.phrase === v.n)).flatMap((v) => {
        const autres = voc.filter((y) => y.n !== v.n && !memeMot(y.mot, v.mot) && compterMot(v.t, y.mot) === 0).slice(0, 2).map(forme);
        return autres.length < 2 ? [] : [brute(v, `Quel mot manque ? ${trouer(v.t, v.mot)}`, forme(v), { choix: [autres[0]!, forme(v), autres[1]!], explication: v.t })];
      });
      return vide([...q, ...t].slice(0, n));
    }
    case "tri": {
      const { etals, elements } = categories(l);
      return vide(elements.slice(0, n).map((x) => brute(x, x.element, etals[x.rang]!)), { etals });
    }
    case "phrase":
      return vide(courtes.filter((p) => p.t.split(/\s+/).length <= 14).slice(0, n).map((p) => brute(p, sansPoint(p.t), sansPoint(p.t))));
    case "trous": {
      const pris = voc.filter((v, i) => voc.findIndex((x) => x.n === v.n) === i).slice(0, n);
      return vide(pris.map((v) => brute(v, trouer(v.t, v.mot), v.mot)), { intrus: voc.filter((v) => !pris.includes(v)).slice(0, 1).map((v) => v.mot) });
    }
    case "frise":
      return vide(dates(l).slice(0, n).map((x) => brute(x, x.fait, x.date)));
    case "carte":
      return vide(
        courtes
          .flatMap((p) => { const c = provincesDans(p.t); return c.length === 1 ? [{ ...p, nom: nomProvince(c[0]!) }] : []; })
          .flatMap((p) => (compterMot(p.t, p.nom) === 1 ? [brute(p, p.nom, trouer(p.t, p.nom))] : []))
          .slice(0, n),
      );
    case "enquete": {
      // Un mot dans trois phrases différentes : chacune, percée, devient un indice.
      const parMot = voc.map((v) => ({ mot: v.mot, dans: courtes.filter((p) => compterMot(p.t, v.mot) === 1) })).filter((x) => x.dans.length >= BORNES_IA.enquete.min).sort((a, b) => b.dans.length - a.dans.length)[0];
      if (!parMot) return vide();
      const suspects = [parMot.mot, ...voc.filter((v) => !memeMot(v.mot, parMot.mot)).slice(0, 3).map((v) => v.mot)];
      return vide(parMot.dans.slice(0, 4).map((p) => brute(p, trouer(p.t, parMot.mot), parMot.mot)), { suspects });
    }
  }
}

const INDICES_MATIERE: [SortieAnalyse["matiere"], RegExp][] = [
  ["mathematique", /\b(?:fraction|addition|multipli|divis|soustrac|calcul|nombre|p[ée]rim[èe]tre|angle|triangle|carr[ée]|numérateur|dizaine|\d+\s*[×+÷−=]\s*\d+)/giu],
  ["univers_social", /\b(?:province|capitale|fonde|colonie|autochtone|nouvelle-france|canada|gouvernement|confédération|territoire|village|peuple|ancêtre|en 1[5-9]\d\d)/giu],
  ["sciences", /\b(?:eau|plante|animal|animaux|insecte|planète|soleil|énergie|vapeur|arbre|forêt|squelette|corps|aimant|gaz|solide|volcan)/giu],
  ["francais", /\b(?:verbe|nom commun|adjectif|phrase|sujet|accord|pluriel|conte|synonyme|participe)/giu],
  ["anglais", /\b(?:the|is|are|have|english|anglais)\b/giu],
];

export function analyseFausse(ctx: Contexte): SortieAnalyse {
  const l = utiles(ctx);
  const texte = l.map((p) => p.t).join(" ");
  const notes = INDICES_MATIERE.map(([m, r]) => ({ m, n: [...texte.matchAll(r)].length })).sort((a, b) => b.n - a.n);
  const matiere = notes[0]!.n ? notes[0]!.m : "francais";
  // Une leçon a au moins trois phrases complètes et un mot de sa matière. C'est grossier : le vrai modèle jugera.
  const utilisable = l.filter((p) => p.t.split(/\s+/).length >= 4).length >= 3 && notes[0]!.n > 0;
  const def = definitions(l);
  const notions = l
    .map((p) => ({ p, titre: def.find((x) => x.n === p.n)?.mot ?? motsPleins(p.t).filter((m) => m.length > 3).slice(0, 2).join(", ") }))
    .filter((x) => x.titre)
    .slice(0, 6)
    .map(({ p, titre }) => ({ titre: accentuer(titre, p.t), phrase: p.n, citation: p.t }));
  const types = TYPES.map((type) => ({ type, ...noter(type, ctx, utilisable) }));
  return { utilisable, matiere, notions, types };
}
/** Les mots comparés perdent leurs accents : on reprend ceux du cours. */
const accentuer = (titre: string, source: string): string => {
  const r = titre.split(", ").map((m) => (source.match(/[\p{L}-]+/gu) ?? []).find((x) => sansAccents(x) === sansAccents(m)) ?? m).join(", ");
  return r.charAt(0).toUpperCase() + r.slice(1);
};
function noter(type: TypeJeu, ctx: Contexte, utilisable: boolean): { note: "tres_adapte" | "adapte" | "informations_manquantes"; raison: string } {
  const lignes = !utilisable || impossible(type, ctx) ? 0 : jeuFaux({ type, notions: [], minutes: 20 }, ctx).lignes.length;
  return { note: lignes < BORNES_IA[type].min ? "informations_manquantes" : ["frise", "carte", "tri", "trous", "quiz"].includes(type) ? "tres_adapte" : "adapte", raison: "" };
}
