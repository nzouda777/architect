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
