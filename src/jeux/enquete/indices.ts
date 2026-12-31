// Le Musée des énigmes : ses suspects, et la lecture d'un indice sur un nombre. Un indice lisible se vérifie : une seule personne doit rester.

/** Les six visiteurs de la maquette. Un jeu écrit sans suspects se joue avec eux. */
export const SUSPECTS: Readonly<Record<string, number>> = { Luce: 12, Théo: 18, Inès: 25, Hugo: 27, Rose: 30, Milo: 36 };

type Test = (n: number) => boolean;
const LECTURES: [RegExp, (x: number) => Test][] = [
  [/\bmultiple de (\d+)/, (x) => (n) => x > 0 && n % x === 0],
  [/\bimpair\b/, () => (n) => n % 2 !== 0],
  [/\bpair\b/, () => (n) => n % 2 === 0],
  [/\bplus petit que (\d+)|\binférieur à (\d+)/, (x) => (n) => n < x],
  [/\bplus grand que (\d+)|\bsupérieur à (\d+)/, (x) => (n) => n > x],
  [/\bsomme de ses (?:deux |trois )?chiffres est (\d+)/, (x) => (n) => [...String(n)].reduce((s, c) => s + Number(c), 0) === x],
];
/** Ce que dit un indice, s'il parle d'un nombre avec des mots connus. `null` : seul un humain peut le vérifier. */
export function lireIndice(texte: string): Test | null {
  const t = texte.toLowerCase();
  // Une négation ou deux conditions dans la même phrase : trop fin pour être lu ici.
  if (/\bn[e’']|\bni\b|\bou\b/.test(t)) return null;
  const lus = LECTURES.flatMap(([motif, faire]) => {
    const m = motif.exec(t);
    return m ? [faire(Number(m.slice(1).find((x) => x !== undefined) ?? 0))] : [];
  });
  return lus.length === 1 ? lus[0]! : null;
}

/** Des suspects numérotés 1, 2, 3… : c'est leur rang dans la liste, pas un indice. Les jeux écrits par l'IA sont ainsi. */
export const simplesRangs = (suspects: Readonly<Record<string, number>>): boolean => Object.values(suspects).sort((a, b) => a - b).every((n, i) => n === i + 1);

/** Vrai si rien de lisible ne contredit la solution, et si, tous les indices étant lisibles, elle est la seule. */
export function solutionUnique(suspects: Readonly<Record<string, number>>, indices: readonly string[], solution: string): boolean {
  const n = suspects[solution];
  if (n === undefined) return false;
  if (simplesRangs(suspects)) return true;
  const lus = indices.map(lireIndice);
  if (lus.some((f) => f && !f(n))) return false;
  return lus.includes(null) || Object.values(suspects).filter((x) => lus.every((f) => f!(x))).length === 1;
}
