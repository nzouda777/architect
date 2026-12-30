import { placerMots } from "./grille";
import { BONUS, BORNES, CASES_BINGO, enGrille, INDICE_MAX, melanger, sansAccents, type ContenuJeu, type LigneJeu, type LigneStudio, type ModeleStudio } from "./modeles";

/** `ligne` : rang de la ligne fautive, à partir de 0. Absent : la faute concerne tout le jeu. */
export type FauteStudio = { code: "peu" | "trop" | "motVide" | "indiceVide" | "motLong" | "unMot" | "motCourt" | "double" | "indiceDouble" | "indiceLong"; ligne?: number; n?: number };

const garnies = (l: readonly LigneStudio[]) => l.map((x, ligne) => ({ mot: x.mot.trim().replace(/\s+/g, " "), indice: x.indice.trim().replace(/\s+/g, " "), ligne })).filter((x) => x.mot || x.indice);

/** Ce qui empêche de donner le jeu. Vide : il est prêt. Le serveur refait ce contrôle. */
export function fautes(modele: ModeleStudio, lignes: readonly LigneStudio[]): FauteStudio[] {
  const b = BORNES[modele];
  const l = garnies(lignes);
  const r: FauteStudio[] = [];
  const [mots, indices] = [new Set<string>(), new Set<string>()];
  for (const x of l) {
    const faute = (code: FauteStudio["code"], n?: number) => r.push({ code, ligne: x.ligne, n });
    const [cle, indice] = [sansAccents(x.mot), sansAccents(x.indice)];
    if (!x.mot) faute("motVide");
    else if (b.unMot && !/^[\p{L}\p{M}]+$/u.test(x.mot)) faute("unMot");
    else if (x.mot.length > b.mot || (modele === "mots" && enGrille(x.mot).length > b.mot)) faute("motLong", b.mot);
    else if (x.mot.length < b.lettres) faute("motCourt", b.lettres);
    else if (mots.has(cle)) faute("double");
    else if (!x.indice) faute("indiceVide");
    else if (x.indice.length > INDICE_MAX) faute("indiceLong", INDICE_MAX);
    // Deux mots pour le même indice : l'élève aurait deux bonnes réponses, dont une comptée fausse.
    else if (indices.has(indice)) faute("indiceDouble");
    mots.add(cle);
    indices.add(indice);
  }
  if (!r.length && l.length < b.min) r.push({ code: "peu", n: b.min });
  if (l.length > b.max) r.push({ code: "trop", n: b.max });
  return r;
}

/** Le jeu tel qu'il entre en base. À n'appeler que sans faute. */
export function construire(modele: ModeleStudio, lignes: readonly LigneStudio[], graine: string): ContenuJeu {
  const l = garnies(lignes);
  const ligne = (x: LigneStudio): LigneJeu => ({ prompt: x.indice, answer: x.mot });
  switch (modele) {
    case "paires":
      return { contenu: {}, lignes: l.map((x) => ({ prompt: x.mot, answer: x.indice })) };
    case "cartes":
      return { contenu: {}, lignes: l.map((x) => ({ prompt: x.indice, answer: x.mot })) };
    case "quiz":
      return {
        contenu: {},
        lignes: l.map((x, i) => {
          const autres = melanger(l.filter((y) => y !== x).map((y) => y.mot), `${graine}:${i}`).slice(0, 2);
          return { ...ligne(x), choices: melanger([x.mot, ...autres], `${graine}:choix:${i}`), explanation: `${x.mot} : ${x.indice}` };
        }),
      };
    case "lettres":
      return { contenu: {}, lignes: l.map((x) => ({ prompt: x.indice, answer: x.mot.toLocaleUpperCase("fr-CA") })) };
    case "bingo": {
      // Seize cases avec peu de mots : chaque mot revient autant de fois, et le reste est offert.
      const fois = Math.floor(CASES_BINGO / l.length);
      const cases = l.flatMap((x) => new Array<string>(fois).fill(x.mot));
      return { contenu: { carte: melanger([...cases, ...new Array<string>(CASES_BINGO - cases.length).fill(BONUS)], graine) }, lignes: l.map(ligne) };
    }
    case "mots": {
      const mots = l.map((x) => enGrille(x.mot));
      return { contenu: placerMots(mots, graine), lignes: l.map((x, i) => ({ prompt: x.indice, answer: mots[i]! })) };
    }
  }
}

/** L'inverse : rouvrir un jeu dans le Studio. */
export const relire = (modele: ModeleStudio, l: readonly Pick<LigneJeu, "prompt" | "answer">[]): LigneStudio[] =>
  l.map((x) => (modele === "paires" ? { mot: x.prompt, indice: x.answer } : { mot: modele === "mots" || modele === "lettres" ? x.answer.toLocaleLowerCase("fr-CA") : x.answer, indice: x.prompt === x.answer ? "" : x.prompt }));
