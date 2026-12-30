import { sansAccents } from "@/jeux/contenu/modeles";

// Des mots tapés par une personne à ce qu'on cherche dans la base : sans accents, sans pluriel, avec les synonymes de l'école.

/** Chaque ligne est un groupe de mots qui veulent dire la même chose. Seulement des débuts de mots, sans accents. */
const SYNONYMES = [
  "moins soustraction soustraire enlever difference retenue",
  "plus addition additionner ajouter somme",
  "fois multiplication multiplier multiple table produit",
  "divise division diviser partage quotient",
  "calcul nombre maths mathematique math chiffre operation",
  "fraction numerateur denominateur demi quart tiers",
  "geometrie forme figure solide angle",
  "mesure longueur metre perimetre aire",
  "francais langue",
  "mot vocabulaire lexique",
  "orthographe dictee lettre",
  "phrase syntaxe grammaire",
  "verbe conjugaison accord temps",
  "lecture lire texte comprehension histoire",
  "synonyme antonyme contraire",
  "science sciences technologie nature",
  "animal animaux bete faune",
  "arbre foret plante boreal feuille",
  "eau pluie glace vapeur liquide",
  "mer ocean fleuve marin",
  "corps sante humain",
  "espace planete astronomie soleil",
  "histoire passe date nouvelle-france ancetre",
  "geographie carte province territoire pays canada",
  "univers social societe",
  "anglais english",
  "logique enigme enquete mystere indice",
  "quiz question questionnaire test",
  "paire association associer memoire",
  "bingo loto",
  "metier travail chantier",
].map((l) => l.split(" "));

const VIDES = new Set("le la les l un une des du de d et ou a au aux en dans sur pour par avec sans qui que ce cet cette ces mon ma mes son sa ses notre nos je j il elle on nous vous est sont jeu jeux".split(" "));
/** « fractions » et « fraction », « animaux » et « animal ». */
export const racine = (m: string): string => (m.length > 4 && m.endsWith("aux") ? `${m.slice(0, -3)}al` : m.length > 3 ? m.replace(/[sx]$/, "") : m);

export const decouper = (texte: string): string[] =>
  sansAccents(texte)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .slice(0, 8);

/** Une liste par mot tapé : le mot, puis ses synonymes. Un résultat doit avoir au moins un mot de chaque liste. */
export function motsCherches(texte: string): string[][] {
  const tous = decouper(texte);
  const utiles = tous.filter((m) => !VIDES.has(m));
  return (utiles.length ? utiles : tous).map((m) => {
    const r = racine(m);
    const voisins = SYNONYMES.filter((g) => g.some((x) => racine(x) === r || (r.length >= 5 && racine(x).startsWith(r)))).flat().map(racine);
    return [...new Set([r, ...voisins])];
  });
}

/** Même règle que la base, pour ce qui se cherche en mémoire : un mot commence par ce qui est demandé. */
export const contient = (texte: string, demandes: readonly (readonly string[])[]): boolean => {
  const l = ` ${decouperTout(texte).join(" ")}`;
  return demandes.length > 0 && demandes.every((g) => g.some((m) => l.includes(` ${m}`)));
};
const decouperTout = (texte: string) => sansAccents(texte).split(/[^a-z0-9]+/).filter(Boolean);
