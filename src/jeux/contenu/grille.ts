import { hasard } from "./modeles";

export type Grille = { grille: string; colonnes: number };
/**
 * Lettres de remplissage : des consonnes seulement. Avec des voyelles tirées au hasard, une grille finit par contenir
 * un mot grossier, sous les yeux d'un enfant.
 */
const REMPLISSAGE = "BCDFGHJLMNPRSTV";

/** Place chaque mot de gauche à droite ou de haut en bas, jamais en diagonale. Grille carrée de 8 à 12 cases. */
export function placerMots(mots: readonly string[], graine: string): Grille {
  const long = Math.max(8, ...mots.map((m) => m.length));
  const suivant = hasard(graine);
  const tirer = (n: number) => Math.floor(suivant() * n);
  for (let cote = long; cote <= 12; cote++) {
    for (let essai = 0; essai < 40; essai++) {
      const cases = new Array<string>(cote * cote).fill("");
      const place = [...mots]
        .sort((a, b) => b.length - a.length)
        .every((mot) => {
          for (let i = 0; i < 80; i++) {
            const droit = suivant() < 0.5;
            const [a, b] = [tirer(cote), tirer(cote - mot.length + 1)];
            const [depart, pas] = droit ? [a * cote + b, 1] : [b * cote + a, cote];
            if ([...mot].every((l, k) => ["", l].includes(cases[depart + k * pas]!))) {
              [...mot].forEach((l, k) => (cases[depart + k * pas] = l));
              return true;
            }
          }
          return false;
        });
      if (place) return { grille: cases.map((c) => c || REMPLISSAGE[tirer(REMPLISSAGE.length)]!).join(""), colonnes: cote };
    }
  }
  // Une ligne par mot : tient toujours, avec huit mots au plus.
  const cote = 12;
  return { grille: Array.from({ length: cote }, (_, y) => (mots[y] ?? "").padEnd(cote, " ")).join("").replace(/ /g, () => REMPLISSAGE[tirer(REMPLISSAGE.length)]!), colonnes: cote };
}

/** Où se trouve un mot : les rangs de ses lettres, ou `null`. Sert au corrigé. */
export function trouverMot({ grille, colonnes }: Grille, mot: string): number[] | null {
  const lignes = grille.length / colonnes;
  for (const pas of [1, colonnes])
    for (let d = 0; d < grille.length; d++) {
      const tient = pas === 1 ? (d % colonnes) + mot.length <= colonnes : Math.floor(d / colonnes) + mot.length <= lignes;
      if (tient && [...mot].every((l, k) => grille[d + k * pas] === l)) return [...mot].map((_, k) => d + k * pas);
    }
  return null;
}

/** Les cases d'une ligne droite, d'un bout à l'autre, dans les huit sens. `null` : les deux cases ne sont pas alignées. */
export function ligneDroite({ grille, colonnes }: Grille, de: number, a: number): number[] | null {
  const [x1, y1, x2, y2] = [de % colonnes, Math.floor(de / colonnes), a % colonnes, Math.floor(a / colonnes)];
  const [dx, dy] = [x2 - x1, y2 - y1];
  if (de === a || Math.max(de, a) >= grille.length || (dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy))) return null;
  return Array.from({ length: Math.max(Math.abs(dx), Math.abs(dy)) + 1 }, (_, k) => de + k * (Math.sign(dy) * colonnes + Math.sign(dx)));
}

/** Comme `trouverMot`, en diagonale et à l'envers aussi. */
export function trouverPartout(g: Grille, mot: string): number[] | null {
  for (let de = 0; de < g.grille.length; de++) {
    if (g.grille[de] !== mot[0]) continue;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1]] as const) {
      const [x, y] = [(de % g.colonnes) + dx * (mot.length - 1), Math.floor(de / g.colonnes) + dy * (mot.length - 1)];
      if (x < 0 || y < 0 || x >= g.colonnes || y >= g.grille.length / g.colonnes) continue;
      const cases = ligneDroite(g, de, y * g.colonnes + x);
      if (cases && cases.map((n) => g.grille[n]).join("") === mot) return cases;
    }
  }
  return null;
}
