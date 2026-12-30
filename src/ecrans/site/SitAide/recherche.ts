import type { Fiche } from "./articles";

/** Sans accents ni majuscules, mots séparés. « L'accord » donne « accord ». */
export const mots = (texte: string): string[] =>
  texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/\b[cdjlmnst]['’]|\bqu['’]/g, " ")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const VIDES = new Set(mots("le la les un une des de du et ou a au aux en dans sur pour par avec sans mon ma mes ton ta tes son sa ses notre nos votre vos je tu il elle on nous vous ils elles me te se ce cet cette ces est suis sont ai as avons avez ont fait faire veux voudrais peux puis comment pourquoi quoi quel quelle quand ne pas plus moi"));

/** Un mot de la question vaut aussi pour ses voisins : chaque ligne est un groupe de synonymes. */
const SYNONYMES = [
  "accord autorisation permission consentement signature autoriser consentir",
  "parent parents mere pere tuteur famille",
  "enfant enfants eleve eleves fils fille",
  "arreter annuler resilier cesser desabonner stopper quitter",
  "supprimer effacer retirer enlever detruire",
  "recu facture preuve",
  "carte visa mastercard bancaire",
  "payer paiement prix argent facturation",
  "imprimer papier impression feuille",
  "appareil tablette ordinateur chromebook telephone ecran ipad",
  "ia intelligence robot chatgpt automatique",
  "cours lecon matiere texte document",
  "classe groupe",
  "erreur faute probleme bogue bug faux",
  "corriger modifier changer",
  "donnees renseignements informations confidentialite prive",
  "signaler plainte denoncer rapporter",
  "tableau tni tbi projecteur projeter",
  "creer ajouter ouvrir commencer debuter nouvelle nouveau",
].map((l) => new Set(l.split(" ")));

/** « parents » et « parent », « cartes » et « carte ». */
const racine = (m: string) => (m.length > 3 ? m.replace(/(?:aux|s|x)$/, (f) => (f === "aux" ? "al" : "")) : m);
const voisins = (m: string): Set<string> => new Set([m, ...SYNONYMES.filter((g) => [...g].some((x) => racine(x) === racine(m))).flatMap((g) => [...g])].map(racine));

/**
 * Classe les réponses. Un mot trouvé tel quel compte plus qu'un synonyme, et le titre plus que le reste.
 * Tout se passe dans le navigateur : ce que la personne écrit ne part nulle part.
 */
export function chercher(fiches: readonly Fiche[], question: string): Fiche[] {
  const tous = mots(question);
  const utiles = tous.filter((m) => !VIDES.has(m));
  const cherches = (utiles.length ? utiles : tous).slice(0, 12);
  if (!cherches.length) return [];
  return fiches
    .map((f) => {
      const titre = mots(f.titre).map(racine);
      const texte = mots(f.texte).map(racine);
      const poids = (m: string) => {
        const r = racine(m);
        const commence = (x: string) => x === r || (r.length >= 4 && x.startsWith(r));
        if (titre.some(commence)) return 6;
        if (texte.some(commence)) return 4;
        const v = voisins(m);
        return titre.some((x) => v.has(x)) ? 3 : texte.some((x) => v.has(x)) ? 1 : 0;
      };
      const points = cherches.map(poids);
      return { f, total: points.reduce((a: number, b) => a + b, 0), trouves: points.filter(Boolean).length };
    })
    // Au moins la moitié des mots : une longue question ne ramène pas tout le centre d'aide.
    .filter((x) => x.trouves * 2 >= cherches.length && x.total > 0)
    .sort((a, b) => b.trouves - a.trouves || b.total - a.total)
    .map((x) => x.f);
}
