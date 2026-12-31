import { route } from "@/routes";

// Le modèle d'un jeu et l'écran où il se joue. L'adresse porte `?defi=` pour un devoir, `?jeu=` pour un jeu précis : l'écran du jeu
// redemande tout au serveur, qui vérifie le droit et `peutJouer`.
const ECRANS = {
  mots: "JeuMots",
  quiz: "JeuPhare",
  calcul: "JeuCalcul",
  tri: "JeuTri",
  paires: "JeuPaires",
  phrase: "JeuPhrase",
  bingo: "JeuBingo",
  lettres: "JeuLettres",
  cartes: "JeuCartes",
  trous: "JeuTrous",
  frise: "JeuFrise",
  carte: "JeuGeo",
  enquete: "JeuEnquete",
} as const;

export function cheminJeu(modele: string, precis?: { defi: string } | { jeu: string } | { equipe: string } | { tournoi: string; finale?: "1" }): string {
  const ecran = modele in ECRANS ? ECRANS[modele as keyof typeof ECRANS] : null;
  return `${ecran ? route(ecran) : route("Arcade")}${precis ? `?${new URLSearchParams(precis)}` : ""}`;
}

/** Le jeu d'une adresse : « tour-de-calcul » donne `calcul`. */
const PAR_ADRESSE = new Map(Object.entries(ECRANS).map(([modele, ecran]) => [route(ecran).split("/").at(-1)!, modele]));
export const modeleDe = (adresse: string): string | null => PAR_ADRESSE.get(adresse) ?? null;
