import { BONUS, type LigneStudio, type ModeleStudio } from "./modeles";

// L'aperçu élève du Studio, calculé comme dans la maquette (`Studio.dc.html`). Un dessin, pas une partie.

export type Tuile = { texte: string; ton: "jaune" | "blanc" | "bonus" };
export type Apercu = { grand: string | null; colonnes: number; tuiles: Tuile[] };

const jaune = (texte: string): Tuile => ({ texte, ton: "jaune" });
const blanc = (texte: string): Tuile => ({ texte, ton: "blanc" });
const LETTRES = "EAOTIRNSLUPMDC";

export function apercu(modele: ModeleStudio, lignes: readonly LigneStudio[], textes: { exemple: LigneStudio; retourner: string }): Apercu {
  const l = lignes.filter((x) => x.mot.trim());
  const un = l[0] ?? textes.exemple;
  switch (modele) {
    case "paires":
      return { grand: null, colonnes: 2, tuiles: l.flatMap((x, i) => [jaune(x.mot), blanc(l[(i + 2) % l.length]!.indice)]) };
    case "quiz":
      return { grand: un.indice, colonnes: 2, tuiles: l.slice(0, 4).reverse().map((x) => jaune(x.mot)) };
    case "lettres": {
      const m = [...un.mot.trim().toLocaleUpperCase("fr-CA")].slice(0, 12);
      const n = m.length;
      return { grand: un.indice, colonnes: Math.min(6, Math.max(3, n)), tuiles: m.map((_, i) => jaune(m[(i * 2 + (n % 2 ? 1 : i * 2 >= n ? 1 : 0)) % n]!)) };
    }
    case "bingo": {
      const tuiles = l.map((x) => blanc(x.mot));
      tuiles.splice(4, 0, { texte: BONUS, ton: "bonus" });
      return { grand: null, colonnes: 3, tuiles };
    }
    case "mots": {
      const n = Math.min(12, Math.max(8, ...l.map((x) => x.mot.length)));
      return {
        grand: null,
        colonnes: n,
        tuiles: l.slice(0, 8).flatMap((x, j) => {
          const m = x.mot.toLocaleUpperCase("fr-CA").replace(/[^A-ZÀ-Ü]/g, "").slice(0, n);
          const debut = (j * 2) % (n - m.length + 1);
          return Array.from({ length: n }, (_, i) => blanc(i >= debut && i < debut + m.length ? m[i - debut]! : LETTRES[(i * 5 + j * 3) % LETTRES.length]!));
        }),
      };
    }
    case "cartes":
      return { grand: un.indice, colonnes: 1, tuiles: [jaune(textes.retourner)] };
  }
}
