import "server-only";
import { sansAccents } from "@/jeux/contenu/modeles";

// Outils de comparaison de mots, et la liste de ce qui n'a pas sa place devant un enfant.

export const motsDe = (s: string): string[] => sansAccents(s).replace(/[’]/g, "'").match(/[\p{L}\d]+/gu) ?? [];
const VIDES = new Set(
  "a ai ainsi alors apres au aucun aussi autre autres aux avant avec avoir beaucoup bien c ca car ce cela celle celles celui ces cet cette ceux chaque chez comme comment d dans de depuis des deux donc dont du elle elles en encore ensuite entre est et etaient etait etc ete etre eux fait faire fois font ici il ils j je jusqu l la le les leur leurs lors lui m ma mais me meme mes moins mon n ne ni non nos notre nous on ont ou par parce pas pendant peu peut peuvent plus plusieurs pour pourquoi puis qu quand que quel quelle quelles quels qui quoi s sa sans se selon ses si son sont sous souvent sur surtout t ta te tes toi ton toujours tous tout toute toutes tres tu un une vers voici voila vos votre vous y".split(" "),
);
export const estVide = (m: string): boolean => VIDES.has(sansAccents(m));
/** Mots qui portent le sens. Un nombre compte. */
export const motsPleins = (s: string): string[] => motsDe(s).filter((m) => !VIDES.has(m) && (m.length > 2 || /^\d+$/.test(m)));
/** Même mot, au pluriel ou au féminin près. */
export const racine = (m: string): string => sansAccents(m).replace(/(?:euses|euse|eux)$/, "eu").replace(/(?:elles|elle|els)$/, "el").replace(/aux$/, "al").replace(/(?:es|s|x|e)$/, "");
export const memeMot = (a: string, b: string): boolean => sansAccents(a) === sansAccents(b) || (a.length > 3 && racine(a) === racine(b));

const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’]/g, "['’]");
const entier = (mot: string, drapeaux: string) => new RegExp(`(?<![\\p{L}\\p{M}\\d])${echapper(mot)}(?![\\p{L}\\p{M}\\d])`, drapeaux);
/** Le mot entier, tel qu'écrit dans la phrase, sans regarder les majuscules. */
export const contientMot = (phrase: string, mot: string): boolean => mot.trim() !== "" && entier(mot.trim(), "iu").test(phrase);
export const compterMot = (phrase: string, mot: string): number => [...phrase.matchAll(entier(mot, "giu"))].length;
export const TROU = "______";
export const trouer = (phrase: string, mot: string): string => phrase.replace(entier(mot, "iu"), TROU);

/** Part des mots pleins de `s` présents dans `source`, au pluriel ou au féminin près. 1 : tout vient du cours. */
export function appui(s: string, source: string): number {
  const pleins = motsPleins(s);
  if (!pleins.length) return 1;
  const dans = new Set(motsDe(source).map(racine));
  return pleins.filter((m) => dans.has(racine(m))).length / pleins.length;
}

/** Mots interdits, sans accents. Mot entier : « connaissance » et « assassin » ne sont pas « con » ni « ass ». */
const INTERDITS = new Set(
  ("merde merdes merdique putain putains pute putes con conne cons connes connard connards connasse connasses salope salopes salaud salauds encule encules enculer nique niquer niquez bite bites couille couilles chatte chier chiant foutre bordel batard batards petasse pedophile pornographie porno sexe sexuel sexuelle sexuels sexuelles viol violer violeur suicide suicider suicides cocaine heroine crack cannabis " +
    "tabarnak tabarnac calisse calice crisse criss osti ostie esti ciboire viarge pogne-cul marde plotte plottes fif fifs tapette tapettes gouine negre negres negresse youpin bougnoule bicot " +
    "fuck fucking fucker shit bitch bitches asshole bastard cunt dick pussy slut whore nigger nigga faggot porn").split(" "),
);
/** « calice » d'une fleur et « héroïne » d'un roman restent possibles dans leur cours : ils ne sont bloqués que s'ils n'y sont pas. */
const AMBIGUS = new Set(["calice", "crisse", "chatte", "sexe", "sexuel", "sexuelle", "sexuels", "sexuelles", "heroine"]);
export const motInterdit = (s: string, cours = ""): boolean => {
  const dans = new Set(motsDe(cours));
  return motsDe(s).some((m) => INTERDITS.has(m) && !(AMBIGUS.has(m) && dans.has(m)));
};
