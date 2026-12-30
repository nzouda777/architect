import type { TypeJeu } from "./contrats";

/** Couleur, signe et trois tuiles de chaque jeu, comme dans la maquette `MoteurIA`. `fonce` : l'encre est foncée sur cette couleur. */
export const DESSINS: Record<TypeJeu, { couleur: string; signe: string; tuiles: string[]; fonce?: true }> = {
  mots: { couleur: "#1B6B3C", signe: "Aa", tuiles: ["G", "E", "L"] },
  quiz: { couleur: "#A8551B", signe: "?", tuiles: ["A", "B", "C"] },
  paires: { couleur: "#1B6B3C", signe: "2", tuiles: ["Mot", "="] },
  tri: { couleur: "#0F6E7C", signe: "3", tuiles: ["A", "B", "C"] },
  phrase: { couleur: "#0F6E7C", signe: "ab", tuiles: ["Il", "gèle"] },
  lettres: { couleur: "#F6C445", signe: "zA", tuiles: ["O", "T", "M"], fonce: true },
  bingo: { couleur: "#9C2C10", signe: "16", tuiles: ["42", "18"] },
  cartes: { couleur: "#8CCB9C", signe: "↻", tuiles: ["Mot", "?"], fonce: true },
  trous: { couleur: "#1D6E8F", signe: "…", tuiles: ["Le", "…"] },
  frise: { couleur: "#7A2A5B", signe: "1→", tuiles: ["1", "2", "3"] },
  carte: { couleur: "#1D6E8F", signe: "N", tuiles: ["N", "S"] },
  enquete: { couleur: "#20275E", signe: "!", tuiles: ["?", "!"] },
};
/** Les mêmes jeux dans la maquette `StudioIA`, avec ses couleurs plus claires. */
export const DESSINS_STUDIO: Record<TypeJeu, { couleur: string; tuiles: string[] }> = {
  tri: { couleur: "#FFC21A", tuiles: ["S", "L", "G"] },
  quiz: { couleur: "#F0764B", tuiles: ["A", "B", "C"] },
  paires: { couleur: "#8FD3A5", tuiles: ["?", "?"] },
  phrase: { couleur: "#7CC7D3", tuiles: ["L’eau", "gèle"] },
  mots: { couleur: "#A9B7FF", tuiles: ["G", "E", "L"] },
  lettres: { couleur: "#F6C445", tuiles: ["V", "P", "A"] },
  bingo: { couleur: "#E8795A", tuiles: ["1", "2", "3"] },
  cartes: { couleur: "#8CCB9C", tuiles: ["Mot", "?"] },
  trous: { couleur: "#7CC7D3", tuiles: ["L’eau", "…"] },
  enquete: { couleur: "#A9B7FF", tuiles: ["?", "!"] },
  frise: { couleur: "#DDE1F3", tuiles: ["1", "2", "3"] },
  carte: { couleur: "#DDE1F3", tuiles: ["N", "S"] },
};

export interface Tuile {
  t: string;
  fond: string;
  encre: string;
  bord?: string;
}
export interface Mini {
  fond: string;
  encre: string;
  grand: string;
  colonnes: number;
  ecart: string;
  hauteur: string;
  rayon: string;
  taille: string;
  tuiles: Tuile[];
}
export interface LigneMini {
  a: string;
  b: string;
  choix?: string[];
}
const [BLANC, NUIT, JAUNE, ROUGE] = ["#FFFFFF", "#141B3D", "#FFC21A", "#C8401A"];
const REMPLISSAGE = "EAOTIRNSLUPMDC";

/** L'aperçu élève de la maquette, calculé avec les lignes gardées. Un dessin, pas une partie. */
export function mini(type: TypeJeu, l: readonly LigneMini[], etals: readonly string[], textes: { cache: string; oublie: string; hesite: string; trouve: string }): Mini {
  const d = DESSINS[type];
  const t = (x: string, fond = BLANC, encre = NUIT, bord?: string): Tuile => ({ t: x, fond, encre, bord });
  const m: Mini = { fond: d.couleur, encre: d.fonce ? NUIT : BLANC, grand: "", colonnes: 2, ecart: "8px", hauteur: "46px", rayon: "11px", taille: "15px", tuiles: [] };
  const un = l[0];
  if (!un) return m;
  const [a, b] = [l.map((x) => x.a), l.map((x) => x.b)];
  switch (type) {
    case "mots": {
      const tuiles: Tuile[] = [];
      for (let r = 0; r < 7; r++) {
        const mot = r % 2 === 0 && a[r / 2] ? a[r / 2]!.toLocaleUpperCase("fr-CA").slice(0, 9) : "";
        const debut = mot ? (r * 2) % (10 - mot.length) : 0;
        for (let i = 0; i < 9; i++) {
          const dans = mot !== "" && i >= debut && i < debut + mot.length;
          tuiles.push(t(dans ? mot[i - debut]! : REMPLISSAGE[(i * 5 + r * 3) % 14]!, dans && r === 0 ? "#BFE8CB" : BLANC));
        }
      }
      return { ...m, colonnes: 9, ecart: "2px", hauteur: "25px", rayon: "4px", taille: "14px", tuiles };
    }
    case "quiz":
      return { ...m, grand: un.a, colonnes: 1, tuiles: (un.choix ?? []).map((x) => t(x)) };
    case "paires":
      return { ...m, hauteur: "58px", taille: "14px", tuiles: [t(un.a, JAUNE), t("?", ROUGE, BLANC), t("?", ROUGE, BLANC), t(un.b, JAUNE), t("?", ROUGE, BLANC), t("?", ROUGE, BLANC)] };
    case "tri":
      return { ...m, grand: un.a, colonnes: Math.max(1, etals.length), hauteur: "96px", taille: "14px", tuiles: etals.map((x) => t(x, ROUGE, BLANC)) };
    case "phrase": {
      const mots = un.a.replace(/[.,;:]/g, "").split(" ").filter(Boolean).slice(0, 9);
      return { ...m, colonnes: 3, hauteur: "40px", tuiles: (mots.length % 2 === 0 ? [...mots].reverse() : mots.map((_, i) => mots[(i * 4 + 2) % mots.length]!)).map((x) => t(x, JAUNE)) };
    }
    case "lettres": {
      const mot = [...un.a.toLocaleUpperCase("fr-CA")];
      return { ...m, colonnes: Math.max(1, Math.min(6, mot.length)), taille: "19px", tuiles: mot.reverse().map((x) => t(x, ROUGE, BLANC)) };
    }
    case "bingo":
      return { ...m, grand: un.b, hauteur: "50px", tuiles: [...a].reverse().map((x, i) => (i === 0 ? t(x, ROUGE, BLANC) : t(x, "#FFF0C2"))) };
    case "cartes":
      return { ...m, grand: un.a, colonnes: 3, taille: "13px", tuiles: [t(textes.oublie, ROUGE, BLANC), t(textes.hesite, JAUNE), t(textes.trouve, "#1B6B3C", BLANC)] };
    case "trous":
      return { ...m, grand: un.a, tuiles: b.map((x) => t(x, JAUNE)) };
    case "frise":
      return { ...m, grand: a.at(-1)!, colonnes: 1, hauteur: "38px", tuiles: [t(`1. ${un.a}`, "#BFE8CB"), ...Array.from({ length: Math.max(1, a.length - 1) }, () => t("", "transparent", BLANC, "2px dashed currentColor"))] };
    case "carte":
      return { ...m, grand: un.b, hauteur: "54px", tuiles: a.map((x, i) => t(i === 0 ? x : "?", i === 0 ? "#FFE3B0" : "#5FB4CF")) };
    case "enquete":
      return { ...m, colonnes: 1, tuiles: a.map((x, i) => (i === 0 ? t(x) : t(textes.cache, "#39427F", BLANC))) };
  }
}
