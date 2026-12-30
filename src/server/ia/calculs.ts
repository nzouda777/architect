import "server-only";

// Les calculs sont refaits ici, avec des fractions exactes : le modèle n'est jamais cru sur un nombre.

export interface Fraction {
  n: number;
  d: number;
}
const pgcd = (a: number, b: number): number => (b ? pgcd(b, a % b) : Math.abs(a));
const fr = (n: number, d = 1): Fraction | null => {
  if (!d || !Number.isSafeInteger(n) || !Number.isSafeInteger(d)) return null;
  const g = (pgcd(n, d) || 1) * (d < 0 ? -1 : 1);
  return { n: n / g, d: d / g };
};
export const egales = (a: Fraction, b: Fraction): boolean => a.n === b.n && a.d === b.d;

const NOMBRE = String.raw`\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?`;
function decimal(s: string): Fraction | null {
  const [e = "", f = ""] = s.replace(/[ \u00a0\u202f]/g, "").replace(",", ".").split(".");
  return f.length > 6 ? null : fr(Number(e + f), 10 ** f.length);
}
/** Une réponse entière : « 56 », « 1/2 », « 0,5 », « 25 % », avec une unité courte derrière. `null` : ce n'est pas un nombre. */
export function nombreDe(s: string): Fraction | null {
  const m = new RegExp(String.raw`^\s*(-?)\s*(${NOMBRE})(?:\s*/\s*(\d+))?\s*(%)?\s*(?:\p{L}{1,12}\.?|\$|°C?)?\s*$`, "u").exec(s);
  if (!m) return null;
  const a = decimal(m[2]!);
  if (!a) return null;
  const signe = m[1] ? -1 : 1;
  return fr(a.n * signe, a.d * (m[3] ? Number(m[3]) : 1) * (m[4] ? 100 : 1));
}

const JETON = new RegExp(String.raw`\s*(?:(${NOMBRE})|([-+−–×xX*·÷/:()]))`, "y");
const SIGNES: Record<string, string> = { "−": "-", "–": "-", x: "*", X: "*", "×": "*", "·": "*", "÷": "/", ":": "/" };
/** Calcule « 3 + 4 × 5 » avec les priorités. `null` : ce n'est pas un calcul complet. */
export function calculer(s: string): Fraction | null {
  const jetons: (Fraction | string)[] = [];
  JETON.lastIndex = 0;
  const net = s.trim();
  while (JETON.lastIndex < net.length) {
    const m = JETON.exec(net);
    if (!m) return null;
    if (m[1]) {
      const n = decimal(m[1]);
      if (!n) return null;
      jetons.push(n);
    } else jetons.push(SIGNES[m[2]!] ?? m[2]!);
  }
  if (jetons.length > 40) return null;
  let i = 0;
  const facteur = (): Fraction | null => {
    const j = jetons[i++];
    if (j === "-") {
      const f = facteur();
      return f && { n: -f.n, d: f.d };
    }
    if (j === "(") {
      const v = somme();
      return jetons[i++] === ")" ? v : null;
    }
    return typeof j === "object" ? j : null;
  };
  const produit = (): Fraction | null => {
    let a = facteur();
    while (a && (jetons[i] === "*" || jetons[i] === "/")) {
      const o = jetons[i++];
      const b = facteur();
      a = b && (o === "*" ? fr(a.n * b.n, a.d * b.d) : fr(a.n * b.d, a.d * b.n));
    }
    return a;
  };
  const somme = (): Fraction | null => {
    let a = produit();
    while (a && (jetons[i] === "+" || jetons[i] === "-")) {
      const o = jetons[i++];
      const b = produit();
      a = b && fr(a.n * b.d + (o === "+" ? 1 : -1) * b.n * a.d, a.d * b.d);
    }
    return a;
  };
  const v = somme();
  return i === jetons.length ? v : null;
}

const EXPRESSION = String.raw`[(]*\s*(?:${NOMBRE})(?:\s*[)]*\s*[-+−–×xX*·÷/:]\s*[(]*\s*(?:${NOMBRE}))+\s*[)]*`;
const PARTIES: [RegExp, number, number][] = [
  [/\bmoiti[ée] de\s+/iu, 1, 2],
  [/\btiers de\s+/iu, 1, 3],
  [/\bquart de\s+/iu, 1, 4],
  [/\bdouble de\s+/iu, 2, 1],
  [/\btriple de\s+/iu, 3, 1],
];
/** Le calcul demandé par un énoncé : « 7 × 8 », « Combien font 45 + 38 ? », « la moitié de 150 ». Une date « 12/05/2024 » n'en est pas un. */
export function calculDemande(s: string): Fraction | null {
  for (const [r, n, d] of PARTIES) {
    const m = new RegExp(r.source + `(${NOMBRE})`, "iu").exec(s);
    const x = m?.[1] ? decimal(m[1]) : null;
    if (x) return fr(x.n * n, x.d * d);
  }
  const l = [...s.matchAll(new RegExp(EXPRESSION, "gu"))].map((m) => m[0].trim()).filter((x) => !/^\d+\s*[/:–-]\s*\d+$/.test(x) || /^\s*(?:combien|calcule|quel)/iu.test(s) || s.trim() === x);
  return l.length === 1 ? calculer(l[0]!) : null;
}
/** Une égalité fausse dans un texte : « 7 × 8 = 54 ». Une seule suffit à refuser. */
export function egaliteFausse(s: string): boolean {
  for (const m of s.matchAll(new RegExp(String.raw`(${EXPRESSION}|${NOMBRE})\s*=\s*(${EXPRESSION}|${NOMBRE})`, "gu"))) {
    const [a, b] = [calculer(m[1]!), calculer(m[2]!)];
    if (a && b && !egales(a, b)) return true;
  }
  return false;
}
