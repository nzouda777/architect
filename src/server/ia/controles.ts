import "server-only";
import { BORNES_IA, type Doute, type Refus, type TypeJeu } from "@/ecrans/ia/contrats";
import { BONUS, CASES_BINGO, enGrille, melanger, sansAccents, type ContenuJeu, type LigneJeu } from "@/jeux/contenu/modeles";
import { placerMots, trouverMot } from "@/jeux/contenu/grille";
import { calculDemande, egales, egaliteFausse, nombreDe } from "./calculs";
import { codeDe, provincesDans } from "./lieux";
import { appui, compterMot, contientMot, memeMot, motInterdit, motsDe, motsPleins, racine, TROU } from "./mots";
import { chercherNoms } from "./noms";
import { verifierJeu, type LigneBrute, type SortieJeu } from "./schemas";

// Les contrôles faits par le code, jamais par le modèle. Une ligne refusée disparaît et se compte : rien n'est inventé à sa place.
// Une ligne qu'on ne peut pas prouver reste, avec un doute écrit devant l'enseignant.

export interface Contexte {
  phrases: readonly string[];
  /** Rangs des phrases qui ressemblent à une consigne : elles ne prouvent rien. */
  ecartees: readonly number[];
  annee: number | null;
  prenoms: readonly string[];
  liberte: "fidele" | "equilibre" | "creatif";
}
export interface LigneIA {
  id: string;
  a: string;
  b: string;
  choix?: string[];
  explication?: string;
  phrase: number;
  source: string;
  garde: boolean;
  validee: boolean;
  /** Pas encore montrée : « Proposer une autre ligne ». */
  reserve: boolean;
  doute: Doute | null;
}
/** Ce qui va avec les lignes, selon le jeu. */
export interface Commun {
  etals: string[];
  intrus: string[];
  suspects: string[];
}
export type Proposition = Commun & { lignes: LigneIA[]; refus: Refus[] };

/** Nombre de mots qu'un élève lit d'un coup, selon son année. */
const MOTS_PAR_ANNEE: Record<number, number> = { 1: 8, 2: 11, 3: 15, 4: 18, 5: 22, 6: 26 };
export const motsMax = (annee: number | null): number => MOTS_PAR_ANNEE[annee ?? 4] ?? 18;
const compterMots = (s: string) => s.split(/\s+/).filter((m) => /[\p{L}\d]/u.test(m)).length;

/** Même texte, aux espaces et à la forme de l'apostrophe près. Rien d'autre n'est pardonné. */
const exact = (s: string) => s.normalize("NFC").replace(/[’ʼ]/g, "'").replace(/\s+/g, " ").trim();
export const estSource = (citation: string, phrase: string): boolean => {
  const c = exact(citation);
  return c.length > 0 && (compterMots(c) >= 3 || c === exact(phrase)) && exact(phrase).includes(c);
};
const sansFin = (s: string) => exact(s).replace(/[\s.!?…;:,]+$/, "");
const propre = (s: string) => s.normalize("NFC").replace(/[\p{C}<>]/gu, "").replace(/\s+/g, " ").trim();
const majuscule = (s: string) => s.charAt(0).toLocaleUpperCase("fr-CA") + s.slice(1);
const cle = (s: string) => sansAccents(s).replace(/[’]/g, "'").replace(/\s+/g, " ").replace(/[.!?…]+$/, "");

type Essai = { a: string; b: string; choix?: string[]; explication?: string; source: string };
type Verdict = { refus: Refus } | { a: string; b: string; choix?: string[]; doute: Doute | null };
const non = (refus: Refus): Verdict => ({ refus });

/** Le nom d'un étal, sur un téléphone. */
const ETAL_MAX = 24;
/** Longueur la plus grande de chaque champ, selon ce que le jeu peut afficher. */
const LONGUEURS: Record<TypeJeu, [a: number, b: number]> = {
  mots: [10, 160], quiz: [160, 80], paires: [40, 160], tri: [40, ETAL_MAX], phrase: [160, 160], lettres: [12, 160], bingo: [24, 160], cartes: [80, 160], trous: [160, 40], frise: [120, 4], carte: [60, 160], enquete: [160, 40],
};
const UN_MOT = /^[\p{L}\p{M}]+$/u;

/** Une ligne, seule. `humain` : l'enseignant l'a écrite lui-même, il peut s'écarter du cours, pas d'un calcul juste. */
export function controlerLigne(type: TypeJeu, l: Essai, commun: Commun, ctx: Contexte, humain = false): Verdict {
  const cours = ctx.phrases.filter((_, i) => !ctx.ecartees.includes(i + 1)).join(" ");
  let [a, b] = [propre(l.a), propre(l.b)];
  const explication = l.explication ?? "";
  if (type === "phrase") b = a = sansFin(a);
  if (!a || !b) return non("vide");
  const tout = [a, b, explication, ...(l.choix ?? [])].join(" ");
  if (motInterdit(tout, cours)) return non("interdit");
  // Le trou est rempli avant de chercher un nom : « Jacques ______ » est Jacques Cartier, pas un élève. La réponse vidée de son nom reste contrôlée seule.
  const pleins = [a.replace(TROU, () => b), b.replace(TROU, () => a), explication, ...(l.choix ?? [])];
  if (chercherNoms(pleins, { prenoms: ctx.prenoms }).length) return non("nom");
  const [maxA, maxB] = LONGUEURS[type];
  if (a.length > maxA || b.length > maxB || (l.choix ?? []).some((c) => c.length > maxB) || explication.length > 400) return non("long");
  // Le vocabulaire court des jeux de mots n'est pas concerné : seule une phrase à lire l'est.
  const lire = motsMax(ctx.annee);
  if ([a, b].some((x) => compterMots(x) > lire) || compterMots(explication) > lire * 2) return non("long");
  if (egaliteFausse(tout)) return non("calcul");
  const s = l.source;
  const present = humain || contientMot(s, a);
  let doute: Doute | null = null;
  const douter = (d: Doute) => (doute ??= d);

  switch (type) {
    case "mots":
    case "lettres": {
      if (!UN_MOT.test(a)) return non("mot");
      const n = type === "mots" ? enGrille(a).length : [...a].length;
      if (n < 3 || n > (type === "mots" ? 10 : 12)) return non("mot");
      if (!present) return non("motAbsent");
      break;
    }
    case "paires":
    case "bingo":
    case "cartes": {
      const calcul = calculDemande(b) ?? calculDemande(a);
      const reponse = calculDemande(b) ? nombreDe(a) : nombreDe(b);
      if (calcul && reponse && !egales(calcul, reponse)) return non("calcul");
      if (!present && !calcul) douter("horsCours");
      break;
    }
    case "quiz": {
      const choix = (l.choix ?? []).map(propre);
      if (choix.length !== 3 || choix.some((c) => !c) || new Set(choix.map(cle)).size !== 3) return non("choix");
      const bonne = choix.find((c) => cle(c) === cle(b));
      if (!bonne || !explication) return non("reponse");
      b = bonne;
      const valeur = nombreDe(b);
      const autres = choix.filter((c) => c !== b);
      if (valeur && autres.some((c) => { const v = nombreDe(c); return v !== null && egales(v, valeur); })) return non("choix");
      const calcul = calculDemande(a);
      if (calcul) {
        if (!valeur || !egales(calcul, valeur)) return non("calcul");
      } else {
        if (valeur && !contientMot(s, b)) douter("calcul");
        if (!humain && !valeur && appui(b, s) < 1) douter("horsCours");
        // Un mauvais choix pris dans la même phrase est peut-être une deuxième bonne réponse. Dans une phrase trouée, un mot déjà lisible ne peut pas l'être.
        if (autres.some((c) => contientMot(s, c) && !(a.includes(TROU) && contientMot(a, c)))) douter("choixProche");
      }
      return { a, b, choix, doute: doute ?? douteDuCours(a, cours, ctx, humain) };
    }
    case "tri": {
      const etal = commun.etals.find((e) => cle(e) === cle(b));
      if (!etal) return non("categorie");
      b = etal;
      if (!present || (!humain && !motsPleins(b).some((m) => motsDe(cours).some((x) => racine(x) === racine(m))))) douter("horsCours");
      else if (!humain && appui(b, s) < 1) douter("deduction");
      a = majuscule(a);
      return { a, b, doute };
    }
    case "phrase": {
      const n = a.split(" ").length;
      if (n < 3 || n > 14) return non("long");
      if (!humain && !exact(s).includes(a)) return non("phrase");
      return { a, b: a, doute: null };
    }
    case "trous": {
      if (a.split(TROU).length !== 2) return non("trou");
      const entiere = a.replace(TROU, () => b);
      if (!humain && !exact(s).includes(sansFin(entiere))) return non("source");
      if (contientMot(a, b)) return non("devoile");
      return { a, b, doute: null };
    }
    case "frise":
      if (!/^\d{3,4}$/.test(b) || Number(b) > 2100) return non("date");
      if (!humain && compterMot(s, b) === 0) return non("date");
      if (contientMot(a, b)) return non("devoile");
      break;
    case "carte": {
      const code = codeDe(a);
      if (!code) return non("lieu");
      if (!humain && !provincesDans(s).includes(code)) return non("lieu");
      if (provincesDans(b).includes(code) || contientMot(b, a)) return non("devoile");
      break;
    }
    case "enquete":
      if (!commun.suspects.some((x) => cle(x) === cle(b))) return non("solution");
      if (contientMot(a, b)) return non("devoile");
      // Le code ne sait pas prouver que les indices mènent à une seule réponse.
      douter("deduction");
      return { a, b, doute };
  }
  if (["mots", "lettres", "paires", "bingo", "cartes"].includes(type) && motsPleins(a).some((m) => motsPleins(b).some((x) => memeMot(m, x)))) return non("devoile");
  return { a, b, doute: doute ?? douteDuCours(type === "frise" ? a : b, cours, ctx, humain) };
}
/** Un indice ou une question dont les mots ne sont pas dans le cours : le modèle a ajouté quelque chose. */
function douteDuCours(texte: string, cours: string, ctx: Contexte, humain: boolean): Doute | null {
  if (humain) return null;
  if (appui(texte.replace(/^(?:quel|quelle|quels|quelles|que|qui|combien|o[ùu]|quand|comment)\b/iu, "").replace(TROU, ""), cours) >= 0.6) return null;
  return ctx.liberte === "fidele" ? "horsCours" : "liberte";
}

/** Deux lignes qui se gênent : la seconde part. */
export function doublon(type: TypeJeu, l: Pick<LigneIA, "a" | "b" | "phrase">, avant: readonly Pick<LigneIA, "a" | "b" | "phrase">[]): Refus | null {
  const [a, b] = [cle(l.a), cle(l.b)];
  const memeA = avant.some((x) => cle(x.a) === a || (["mots", "lettres", "bingo", "tri", "paires"].includes(type) && memeMot(x.a, l.a)));
  if (memeA) return "double";
  if (["mots", "lettres", "bingo", "paires", "cartes", "carte"].includes(type) && avant.some((x) => cle(x.b) === b)) return "indiceDouble";
  if (type === "frise" && avant.some((x) => cle(x.b) === b)) return "date";
  // Une phrase trouée deux fois donne la réponse de l'autre.
  if (type === "trous" && avant.some((x) => x.phrase === l.phrase || cle(x.b) === b)) return "double";
  if (type === "enquete" && avant.length > 0 && cle(avant[0]!.b) !== b) return "solution";
  return null;
}

const liste = (l: readonly string[], max: number, long = 40) => {
  const r: string[] = [];
  for (const x of l.map(propre)) if (x && x.length <= long && !r.some((y) => cle(y) === cle(x))) r.push(x);
  return r.slice(0, max);
};
/** Tout ce que le modèle a répondu pour un jeu, trié : gardé, douteux, refusé. */
export function controler(type: TypeJeu, sortie: SortieJeu, ctx: Contexte, id: (rang: number) => string): Proposition {
  const cours = ctx.phrases.join(" ");
  const sain = (x: string) => !motInterdit(x, cours) && !chercherNoms([x], { prenoms: ctx.prenoms }).length;
  const commun: Commun = {
    etals: type === "tri" ? liste(sortie.etals, 3, ETAL_MAX).filter(sain) : [],
    suspects: type === "enquete" ? liste(sortie.suspects, 6).filter(sain) : [],
    intrus: [],
  };
  const lignes: LigneIA[] = [];
  const refus: Refus[] = [];
  const passer = (l: LigneBrute) => {
    const source = ctx.phrases[l.phrase - 1];
    if (!source || ctx.ecartees.includes(l.phrase) || !estSource(l.citation, source)) return void refus.push("source");
    const v = controlerLigne(type, { a: l.a, b: l.b, choix: l.choix ?? undefined, explication: l.explication ? propre(l.explication) : undefined, source }, commun, ctx);
    if ("refus" in v) return void refus.push(v.refus);
    const ligne: LigneIA = { id: id(lignes.length), a: v.a, b: v.b, choix: v.choix, explication: type === "quiz" && l.explication ? propre(l.explication) : undefined, phrase: l.phrase, source, garde: true, validee: false, reserve: false, doute: v.doute };
    const double = doublon(type, ligne, lignes);
    if (double) return void refus.push(double);
    lignes.push(ligne);
  };
  for (const l of sortie.lignes) passer(l);
  const { max, base } = BORNES_IA[type];
  lignes.splice(max);
  // Les lignes sûres d'abord ; le reste attend dans la réserve.
  if (type !== "frise") lignes.sort((x, y) => Number(x.doute !== null) - Number(y.doute !== null));
  if (type === "tri") etalerCategories(lignes, commun);
  lignes.forEach((l, i) => (l.reserve = i >= base));
  if (type === "trous") commun.intrus = liste(sortie.intrus, 2).filter((x) => sain(x) && contientMot(cours, x) && !lignes.some((l) => memeMot(l.b, x)));
  return { ...commun, lignes, refus };
}
/** Un étal sans élément n'a pas sa place. Une ligne par étal passe devant. */
function etalerCategories(lignes: LigneIA[], commun: Commun) {
  commun.etals = commun.etals.filter((e) => lignes.some((l) => l.b === e));
  const premiers = commun.etals.map((e) => lignes.find((l) => l.b === e)!);
  const reste = lignes.filter((l) => !premiers.includes(l));
  lignes.splice(0, lignes.length, ...premiers, ...reste);
}

// ---------------------------------------------------------------- Le jeu entier

export type FauteJeu = { code: Refus | "peu" | "etal" | "jeu"; ligne?: string; n?: number };
/** Refait tous les contrôles sur ce que la personne garde, puis construit le jeu. Rien n'est cru, ni du navigateur, ni d'hier. */
export function batir(type: TypeJeu, l: readonly LigneIA[], commun: Commun, ctx: Contexte, graine: string): { ok: true; jeu: ContenuJeu; lignes: LigneIA[] } | { ok: false; fautes: FauteJeu[] } {
  const gardees = l.filter((x) => x.garde && !x.reserve);
  const fautes: FauteJeu[] = [];
  const vues: LigneIA[] = [];
  for (const x of gardees) {
    const v = controlerLigne(type, x, commun, ctx, x.doute === "corrigee");
    const d = "refus" in v ? v.refus : doublon(type, { ...x, a: v.a, b: v.b }, vues);
    if (d) fautes.push({ code: d, ligne: x.id });
    else if (!("refus" in v)) vues.push({ ...x, a: v.a, b: v.b, choix: v.choix ?? x.choix });
  }
  const { min, max } = BORNES_IA[type];
  if (!fautes.length && vues.length < min) fautes.push({ code: "peu", n: min });
  if (vues.length > max) fautes.push({ code: "long", n: max });
  const etals = commun.etals.filter((e) => vues.some((x) => x.b === e));
  if (type === "tri" && etals.length < 2) fautes.push({ code: "etal" });
  if (fautes.length) return { ok: false, fautes };
  const jeu = verifierJeu(type, construire(type, vues, { ...commun, etals }, graine));
  return jeu ? { ok: true, jeu, lignes: vues } : { ok: false, fautes: [{ code: "jeu" }] };
}

function construire(type: TypeJeu, l: readonly LigneIA[], commun: Commun, graine: string): ContenuJeu {
  const lignes = (f: (x: LigneIA, i: number) => LigneJeu): LigneJeu[] => l.map(f);
  const indice = (x: LigneIA): LigneJeu => ({ prompt: x.b, answer: x.a });
  const direct = (x: LigneIA): LigneJeu => ({ prompt: x.a, answer: x.b });
  switch (type) {
    case "mots":
      return { contenu: placerMots(l.map((x) => enGrille(x.a)), graine), lignes: lignes((x) => ({ prompt: x.b, answer: enGrille(x.a) })) };
    case "lettres":
      return { contenu: {}, lignes: lignes((x) => ({ prompt: x.b, answer: x.a.toLocaleUpperCase("fr-CA") })) };
    case "bingo": {
      const fois = Math.floor(CASES_BINGO / l.length);
      const cases = l.flatMap((x) => new Array<string>(fois).fill(x.a));
      return { contenu: { carte: melanger([...cases, ...new Array<string>(CASES_BINGO - cases.length).fill(BONUS)], graine) }, lignes: lignes(indice) };
    }
    case "quiz":
      return { contenu: {}, lignes: lignes((x, i) => ({ ...direct(x), choices: melanger(x.choix ?? [], `${graine}:${i}`), explanation: x.explication || x.source.slice(0, 400) })) };
    case "tri":
      return { contenu: { etals: commun.etals }, lignes: lignes(direct) };
    case "phrase":
      return { contenu: {}, lignes: lignes((x, i) => ({ prompt: melangerMots(x.a, `${graine}:${i}`), answer: x.a })) };
    case "trous":
      return { contenu: { intrus: commun.intrus.filter((x) => !l.some((y) => memeMot(y.b, x))) }, lignes: lignes(direct) };
    case "frise":
      return { contenu: {}, lignes: [...l].sort((x, y) => Number(x.b) - Number(y.b)).map(direct) };
    case "carte":
      return { contenu: {}, lignes: lignes((x) => ({ prompt: x.b, answer: codeDe(x.a) ?? "" })) };
    case "enquete":
      return { contenu: { suspects: Object.fromEntries(commun.suspects.map((s, i) => [s, i + 1])) }, lignes: lignes(direct) };
    case "paires":
    case "cartes":
      return { contenu: {}, lignes: lignes(direct) };
  }
}
/** Jamais dans le bon ordre : une phrase déjà rangée ne serait pas un exercice. */
function melangerMots(p: string, graine: string): string {
  const mots = p.split(" ");
  for (let i = 0; i < 8; i++) {
    const m = melanger(mots, `${graine}:${i}`).join(" ");
    if (m !== p) return m;
  }
  return [...mots].reverse().join(" ");
}
/** Le corrigé prouvé : chaque mot se retrouve dans la grille. Sert aux tests. */
export const grilleComplete = (j: ContenuJeu): boolean => typeof j.contenu.grille === "string" && typeof j.contenu.colonnes === "number" && j.lignes.every((l) => trouverMot({ grille: j.contenu.grille as string, colonnes: j.contenu.colonnes as number }, l.answer) !== null);

// ---------------------------------------------------------------- Ce que le cours permet

/** La note du modèle ne monte jamais plus haut que ce que le cours permet. */
export function impossible(type: TypeJeu, ctx: Contexte): boolean {
  const p = ctx.phrases.filter((_, i) => !ctx.ecartees.includes(i + 1));
  const { min } = BORNES_IA[type];
  switch (type) {
    case "frise":
      return new Set(p.flatMap((x) => [...x.matchAll(/(?<!\d)(1[0-9]{3}|20\d{2}|[5-9]\d{2})(?!\d|\s*(?:km|m|cm|kg|g|ml|l|°|%|\$|habitants))/gu)].map((m) => m[1]))).size < min;
    case "carte":
      return new Set(p.flatMap(provincesDans)).size < min;
    case "phrase":
      return p.filter((x) => { const n = sansFin(x).split(" ").length; return n >= 3 && n <= Math.min(14, motsMax(ctx.annee)); }).length < min;
    case "trous":
      return p.filter((x) => compterMots(x) >= 4 && compterMots(x) <= motsMax(ctx.annee)).length < min;
    default:
      return new Set(p.flatMap(motsPleins)).size < min * 2;
  }
}
