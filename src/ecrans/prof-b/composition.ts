import { hasard, melanger, sansAccents } from "@/jeux/contenu/modeles";
import { trouverMot } from "@/jeux/contenu/grille";
import type { FicheVue, OptionsFiche } from "./contrats";

// Ce qu'il y a sur chaque feuille, en blocs. L'impression, Word, PowerPoint et PDF partent tous d'ici : une seule règle dit ce qu'un élève voit.
// Une feuille d'élève ne contient jamais une réponse à sa place. Les réponses ne sont que sur les feuilles `corrige`.
// Version simple : une aide de plus. Quand une liste de réponses est donnée, elle est mélangée, annoncée, et jamais réduite à une seule.

export type Question = { texte: string; choix?: readonly string[]; /** Un trait pour écrire. */ trait?: boolean; aide?: string };
export type Reponse = { texte: string; reponse: string; detail?: string };
export type Bloc =
  | { genre: "texte"; texte: string }
  | { genre: "encadre"; titre: string; texte: string }
  | { genre: "questions"; lignes: readonly Question[] }
  | { genre: "reponses"; lignes: readonly Reponse[] }
  /** `parts` : largeur relative de chaque colonne. Une case vide se remplit à la main. */
  | { genre: "tableau"; entetes: readonly string[]; lignes: readonly (readonly string[])[]; parts: readonly number[] }
  /** Deux colonnes à relier par un trait. */
  | { genre: "relier"; lignes: readonly (readonly [string, string])[] }
  /** `lettres` : mots cachés, une lettre par case. Sinon : une carte de bingo. `fortes` : cases du corrigé. */
  | { genre: "grille"; colonnes: number; cases: readonly string[]; lettres: boolean; fortes?: ReadonlySet<number> }
  /** Huit cartes à découper, deux par rangée. */
  | { genre: "cartes"; cases: readonly string[] };
export interface Feuille {
  role: "eleve" | "corrige";
  titre: string;
  niveau?: string;
  consigne?: string;
  blocs: readonly Bloc[];
}

export const CLES = ["prenom", "date", "corrige", "simple", "standard", "banque", "consigne", "solution", "categories", "indices", "motsCaches", "motsATrouver", "element", "categorie", "ordre", "evenement", "personne", "numero", "personnes", "lettres", "premiereLettre", "premierMot", "groupe", "absente", "cocherCategorie", "question", "reponse", "suite"] as const;
/** Les textes de `prof-b.fiche`. */
export type Dire = (cle: (typeof CLES)[number], valeurs?: Record<string, string | number>) => string;

export const CARTES_PAR_PAGE = 8;

/** Mélangé, toujours pareil pour la même fiche, et jamais dans l'ordre de départ : l'ordre donnerait les réponses. */
export function desordre(l: readonly string[], graine: string): string[] {
  for (let i = 0; i < 20; i++) {
    const m = melanger(l, `${graine}:${i}`);
    if (m.some((x, k) => x !== l[k])) return m;
  }
  return [...l].reverse();
}
const banque = (f: FicheVue, dire: Dire): Bloc[] | null => {
  const l = [...new Set(f.lignes.map((x) => x.reponse))];
  return l.length < 2 ? null : [{ genre: "encadre", titre: dire("banque"), texte: desordre(l, f.titre).join(", ") }];
};
const avec = (blocs: Bloc[], plus: Bloc[] | null) => plus && [...blocs, ...plus];
/** Les choix, moins une mauvaise réponse. */
const moinsUnChoix = (choix: readonly string[], reponse: string, graine: string): string[] => {
  const faux = choix.filter((c) => c !== reponse);
  const ote = faux[Math.floor(hasard(graine)() * faux.length)];
  return choix.filter((c) => c !== ote);
};
export const sansIndice = (l: { question: string; reponse: string }) => sansAccents(l.question) === sansAccents(l.reponse);
const CASE_VIDE = "";
/** Un trou assez long pour y écrire. */
const trouLarge = (s: string) => s.replace(/_{3,}/g, "_".repeat(18));

/** Ce que l'élève a devant lui. `simple` : `null` quand ce jeu n'a pas de version plus facile. */
export function corps(f: FicheVue, dire: Dire, simple = false): Bloc[] | null {
  const aEcrire = f.lignes.map((l): Question => ({ texte: l.question, trait: true }));
  switch (f.modele) {
    case "mots": {
      const [avecIndice, montres] = [f.lignes.filter((l) => !sansIndice(l)), f.lignes.filter(sansIndice)];
      const blocs: Bloc[] = [];
      if (avecIndice.length) blocs.push({ genre: "questions", lignes: avecIndice.map((l) => ({ texte: l.question, trait: true })) });
      if (montres.length) blocs.push({ genre: "encadre", titre: dire("motsATrouver"), texte: montres.map((l) => l.reponse).join(", ") });
      if (simple) {
        const aide = avecIndice.length ? banque({ ...f, lignes: avecIndice }, dire) : null;
        if (!aide) return null;
        blocs.push(...aide);
      }
      if (f.grille) blocs.push({ genre: "grille", colonnes: f.grille.colonnes, cases: [...f.grille.grille], lettres: true });
      return blocs;
    }
    case "quiz":
      if (simple && !f.lignes.some((l) => (l.choix?.length ?? 0) > 2)) return null;
      return [{ genre: "questions", lignes: f.lignes.map((l, i) => ({ texte: l.question, choix: l.choix && simple && l.choix.length > 2 ? moinsUnChoix(l.choix, l.reponse, `${f.titre}:${i}`) : l.choix, trait: !l.choix?.length })) }];
    case "calcul":
      if (!simple) return [{ genre: "questions", lignes: aEcrire }];
      return f.lignes.every((l) => l.choix?.length) ? [{ genre: "questions", lignes: f.lignes.map((l) => ({ texte: l.question, choix: l.choix })) }] : avec([{ genre: "questions", lignes: aEcrire }], banque(f, dire));
    case "paires": {
      const relier = (l: FicheVue["lignes"], graine: string): Bloc => {
        const droite = desordre(l.map((x) => x.reponse), graine);
        return { genre: "relier", lignes: l.map((x, i) => [x.question, droite[i]!] as const) };
      };
      if (!simple) return [relier(f.lignes, f.titre)];
      const moitie = Math.ceil(f.lignes.length / 2);
      return f.lignes.length < 4 ? null : [f.lignes.slice(0, moitie), f.lignes.slice(moitie)].flatMap((l, i): Bloc[] => [{ genre: "texte", texte: dire("groupe", { n: i + 1 }) }, relier(l, `${f.titre}:${i}`)]);
    }
    case "tri": {
      const categories = f.categories?.length ? f.categories : [...new Set(f.lignes.map((l) => l.reponse))].sort((a, b) => a.localeCompare(b, "fr"));
      return simple
        ? [{ genre: "tableau", entetes: [dire("element"), ...categories], lignes: f.lignes.map((l) => [l.question, ...categories.map(() => CASE_VIDE)]), parts: [2, ...categories.map(() => 1)] }]
        : [{ genre: "texte", texte: dire("categories", { liste: categories.join(", ") }) }, { genre: "tableau", entetes: [dire("element"), dire("categorie")], lignes: f.lignes.map((l) => [l.question, CASE_VIDE]), parts: [1, 1] }];
    }
    case "phrase":
      return [{ genre: "questions", lignes: f.lignes.map((l, i) => ({ texte: desordre(l.reponse.split(" "), `${f.titre}:${i}`).join(" / "), trait: true, aide: simple ? dire("premierMot", { mot: l.reponse.split(" ")[0]! }) : undefined })) }];
    case "lettres":
      return [{ genre: "questions", lignes: f.lignes.map((l, i) => ({ texte: `${l.question} ${dire("lettres", { lettres: desordre([...l.reponse], `${f.titre}:${i}`).join(" ") })}`, trait: true, aide: simple ? dire("premiereLettre", { lettre: [...l.reponse][0]! }) : undefined })) }];
    case "bingo": {
      const blocs: Bloc[] = f.cases ? [{ genre: "grille", colonnes: 4, cases: f.cases, lettres: false }] : [];
      blocs.push({ genre: "texte", texte: dire("indices") }, { genre: "questions", lignes: f.lignes.map((l) => ({ texte: l.question })) });
      return simple ? avec(blocs, banque(f, dire)) : blocs;
    }
    case "cartes":
      return simple ? null : planches(f).map((cases) => ({ genre: "cartes", cases: cases.map((c) => c.question) }));
    case "trous": {
      const blocs: Bloc[] = [{ genre: "questions", lignes: f.lignes.map((l) => ({ texte: trouLarge(l.question), trait: !/_{3,}/.test(l.question) })) }];
      return simple ? avec(blocs, banque(f, dire)) : blocs;
    }
    case "frise": {
      const premier = f.lignes[0]?.question;
      return [{ genre: "tableau", entetes: [dire("ordre"), dire("evenement")], lignes: desordre(f.lignes.map((l) => l.question), f.titre).map((e) => [simple && e === premier ? "1" : CASE_VIDE, e]), parts: [1, 5] }];
    }
    case "enquete": {
      const tous = f.suspects ?? [];
      const solution = f.lignes[0]?.reponse;
      if (simple && tous.length <= 3) return null;
      const autres = new Set(desordre(tous.map((s) => s.nom).filter((n) => n !== solution), f.titre).slice(0, 2));
      const la = simple ? tous.filter((s) => s.nom === solution || autres.has(s.nom)) : tous;
      const liste: Bloc[] = !la.length ? [] : la.some((s) => s.numero !== null) ? [{ genre: "tableau", entetes: [dire("personne"), dire("numero")], lignes: la.map((s) => [s.nom, String(s.numero ?? "")]), parts: [1, 1] }] : [{ genre: "encadre", titre: dire("personnes"), texte: la.map((s) => s.nom).join(", ") }];
      return [...liste, { genre: "questions", lignes: f.lignes.map((l) => ({ texte: l.question })) }, { genre: "texte", texte: dire("solution") }];
    }
    default: {
      const blocs: Bloc[] = [{ genre: "questions", lignes: aEcrire }];
      return simple ? avec(blocs, banque(f, dire)) : blocs;
    }
  }
}

const explication = (l: FicheVue["lignes"][number]) => (l.explication && !l.explication.endsWith(l.question) ? l.explication : undefined);
export function solutions(f: FicheVue, dire: Dire): Bloc[] {
  if (f.modele === "cartes") return versos(f).map((cases) => ({ genre: "cartes", cases }));
  if (f.modele === "enquete") return [{ genre: "reponses", lignes: [{ texte: dire("reponse", { n: 0 }), reponse: f.lignes[0]?.reponse ?? "" }] }, { genre: "questions", lignes: f.lignes.map((l) => ({ texte: l.question, aide: explication(l) })) }];
  const lignes = f.lignes.map((l): Reponse => {
    const absente = f.modele === "bingo" && f.cases && !f.cases.includes(l.reponse) ? dire("absente") : undefined;
    // La phrase mélangée n'apprend rien de plus sur un corrigé.
    return { texte: sansIndice(l) || f.modele === "phrase" ? "" : l.question, reponse: l.reponse, detail: [absente, explication(l)].filter(Boolean).join(" ") || undefined };
  });
  const blocs: Bloc[] = [{ genre: "reponses", lignes }];
  if (f.modele === "mots" && f.grille) blocs.push({ genre: "grille", colonnes: f.grille.colonnes, cases: [...f.grille.grille], lettres: true, fortes: new Set(f.lignes.flatMap((l) => trouverMot(f.grille!, l.reponse) ?? [])) });
  return blocs;
}

/** Huit cartes par page. Une rangée est toujours complète : sinon le verso ne tombe pas derrière son recto. */
function planches(f: FicheVue) {
  return Array.from({ length: Math.ceil(f.lignes.length / CARTES_PAR_PAGE) }, (_, i) => {
    const l = f.lignes.slice(i * CARTES_PAR_PAGE, (i + 1) * CARTES_PAR_PAGE);
    return l.length % 2 ? [...l, { question: "", reponse: "" }] : l;
  });
}
/** En miroir : l'impression recto verso met chaque réponse au dos de sa carte. */
const versos = (f: FicheVue) => planches(f).map((l) => l.map((_, i) => l[i % 2 ? i - 1 : i + 1]?.reponse ?? ""));

const CLE_SEULE: Dire = (cle) => cle;
/** Un jeu sans version plus facile ne la promet pas. */
export const aDeuxNiveaux = (f: FicheVue): boolean => corps(f, CLE_SEULE, true) !== null;

export const consigneDe = (f: FicheVue, dire: Dire, simple = false): string => {
  if (f.modele === "mots" && f.lignes.every(sansIndice)) return dire("motsCaches");
  if (simple && f.modele === "tri") return dire("cocherCategorie");
  return dire("consigne", { m: simple && f.modele === "calcul" && f.lignes.every((l) => l.choix?.length) ? "quiz" : f.modele });
};

/** Les feuilles, dans l'ordre : version de base, version simple, puis corrigé. Chacune commence une page. */
export function composer(f: FicheVue, o: OptionsFiche, dire: Dire): Feuille[] {
  const corrige = { role: "corrige", titre: dire("corrige", { titre: f.titre }) } as const;
  if (f.modele === "cartes") {
    const dos = o.corrige ? solutions(f, dire) : [];
    // Recto, verso, recto, verso : l'ordre d'une imprimante recto verso.
    return (corps(f, dire) ?? []).flatMap((bloc, i): Feuille[] => [{ role: "eleve", titre: f.titre, blocs: [bloc] }, ...(dos[i] ? [{ ...corrige, blocs: [dos[i]] }] : [])]);
  }
  const simple = o.niveaux ? corps(f, dire, true) : null;
  const eleve = { role: "eleve", titre: f.titre, consigne: consigneDe(f, dire) } as const;
  return [
    { ...eleve, niveau: simple ? dire("standard") : undefined, blocs: corps(f, dire) ?? [] },
    ...(simple ? [{ ...eleve, niveau: dire("simple"), consigne: consigneDe(f, dire, true), blocs: simple }] : []),
    ...(o.corrige ? [{ ...corrige, blocs: solutions(f, dire) }] : []),
  ];
}
