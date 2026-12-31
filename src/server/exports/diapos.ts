import "server-only";
import { consigneDe, corps, solutions, type Bloc, type Question, type Reponse } from "@/ecrans/prof-b/composition";
import type { FicheVue } from "@/ecrans/prof-b/contrats";
import { dire } from "./textes";

// Ce que montre chaque diapositive. Une question, puis sa réponse sur la suivante : la classe a le temps de chercher.
// Quand tout se fait d'un coup (grille, paires, tri, frise, enquête), toutes les réponses viennent après.

export interface Diapo {
  role: "eleve" | "corrige";
  titre: string;
  bloc: Bloc;
}
/** Lignes par diapositive : lisible du fond de la classe. */
const PAR_DIAPO = 5;
const RANGEES = 8;
const UNE_A_UNE: readonly string[] = ["quiz", "calcul", "carte", "lettres", "phrase", "trous", "cartes", "bingo"];

function decouper(b: Bloc): Bloc[] {
  if (b.genre !== "questions" && b.genre !== "reponses" && b.genre !== "tableau" && b.genre !== "relier") return [b];
  const n = b.genre === "relier" || b.genre === "tableau" ? RANGEES : PAR_DIAPO;
  // Pas une dernière diapositive avec une seule ligne : le reste se partage.
  const morceaux = Math.max(1, Math.ceil(b.lignes.length / n));
  const taille = Math.ceil(b.lignes.length / morceaux);
  return Array.from({ length: morceaux }, (_, i) => ({ ...b, lignes: b.lignes.slice(i * taille, (i + 1) * taille) }) as Bloc);
}
const rangs = (b: Bloc): number => (b.genre === "questions" || b.genre === "reponses" ? b.lignes.length : 0);

export interface DiapoNumerotee extends Diapo {
  /** Numéro de la première ligne. `null` : sans numéro. */
  debut: number | null;
}
export function composerDiapos(f: FicheVue, corrige: boolean): DiapoNumerotee[] {
  const debut: DiapoNumerotee = { role: "eleve", titre: f.titre, bloc: { genre: "texte", texte: consigneDe(f, dire) }, debut: null };
  const suite = (role: Diapo["role"], titre: string, blocs: readonly Bloc[]): DiapoNumerotee[] =>
    blocs.flatMap((b) => {
      const l = decouper(b);
      let vu = 1;
      return l.map((bloc, i): DiapoNumerotee => {
        const d = { role, bloc, debut: rangs(bloc) ? vu : null, titre: l.length > 1 ? dire("suite", { titre, n: i + 1, total: l.length }) : titre };
        vu += rangs(bloc);
        return d;
      });
    });

  if (UNE_A_UNE.includes(f.modele)) {
    // Une carte mémoire se lit comme une question.
    const questions: readonly Question[] = f.modele === "cartes" ? f.lignes.map((l) => ({ texte: l.question })) : (corps(f, dire) ?? []).flatMap((b) => (b.genre === "questions" ? [...b.lignes] : []));
    const reponses: readonly Reponse[] = f.modele === "cartes" ? f.lignes.map((l) => ({ texte: l.question, reponse: l.reponse, detail: l.explication })) : solutions(f, dire).flatMap((b) => (b.genre === "reponses" ? [...b.lignes] : []));
    const avant = f.modele === "bingo" ? suite("eleve", dire("grilleBingo"), (corps(f, dire) ?? []).filter((b) => b.genre === "grille")) : [];
    return [
      debut,
      ...avant,
      ...questions.flatMap((q, i): DiapoNumerotee[] => [
        // Au tableau, on calcule d'abord, puis on choisit : les choix du jeu sont montrés s'il en a.
        { role: "eleve", titre: dire("question", { n: i + 1 }), bloc: { genre: "questions", lignes: [{ ...q, trait: false, choix: q.choix ?? (f.modele === "calcul" ? f.lignes[i]?.choix : undefined) }] }, debut: null },
        ...(corrige && reponses[i] ? [{ role: "corrige", titre: dire("reponse", { n: i + 1 }), bloc: { genre: "reponses", lignes: [reponses[i]] }, debut: null } as const] : []),
      ]),
    ];
  }
  const eleve = (corps(f, dire) ?? []).filter((b) => b.genre !== "texte");
  return [debut, ...suite("eleve", f.titre, eleve), ...(corrige ? suite("corrige", dire("corrige", { titre: f.titre }), solutions(f, dire)) : [])];
}
