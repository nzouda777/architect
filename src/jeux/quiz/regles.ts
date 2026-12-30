import { z } from "zod";
import { SCHEMAS } from "../contenu/schemas";
import { pointsDe, type Regles } from "../moteur";

// Phare du savoir et Tour de calcul : une question, des choix, un étage par bonne réponse.
// Une erreur explique, éteint le choix, et l'élève essaie encore ou passe à la suite.

export interface Question {
  id: string;
  texte: string;
  choix: string[];
  reponse: string;
  explication: string;
}
export interface JeuQuiz {
  questions: Question[];
}
export interface EtatQuiz {
  rang: number;
  etages: number;
  /** Choix déjà essayés sur la question en cours. */
  essais: string[];
}
export interface VueQuiz {
  rang: number;
  total: number;
  etages: number;
  /** `null` : la dernière question est faite. */
  question: { texte: string; choix: string[]; eteints: string[] } | null;
}
export const gesteQuiz = z.union([z.strictObject({ choix: z.string().min(1).max(160) }), z.strictObject({ passer: z.literal(true) })]);
type Geste = z.infer<typeof gesteQuiz>;

export const reglesQuestions = (modele: string, lire: Regles<JeuQuiz>["lire"]): Regles<JeuQuiz, EtatQuiz, Geste, VueQuiz> => ({
  modele,
  lire,
  geste: gesteQuiz,
  delai: 350,
  humain: 1000,
  debut: () => ({ rang: 0, etages: 0, essais: [] }),
  jouer(j, e, g) {
    const q = j.questions[e.rang];
    if (!q) return null;
    const suivante = { rang: e.rang + 1, etages: e.etages, essais: [] };
    if ("passer" in g) {
      // On passe seulement après avoir essayé : sinon, une partie se finit sans jouer.
      if (!e.essais.length) return null;
      const fin = suivante.rang >= j.questions.length;
      return { etat: suivante, trace: { genre: "aide", ligne: q.id, juste: null, premier: false, points: 0 }, retour: { ton: "neutre", message: fin ? { cle: "fin" } : { cle: "question", valeurs: { rang: suivante.rang + 1, total: j.questions.length } } } };
    }
    if (!q.choix.includes(g.choix) || e.essais.includes(g.choix)) return null;
    const premier = e.essais.length === 0;
    if (g.choix === q.reponse) return { etat: { ...suivante, etages: e.etages + 1 }, trace: { genre: "reponse", ligne: q.id, juste: true, premier, points: pointsDe(premier) }, retour: { ton: "juste", message: { cle: "exact" } } };
    return { etat: { ...e, essais: [...e.essais, g.choix] }, trace: { genre: "reponse", ligne: q.id, juste: false, premier, points: 0 }, retour: { ton: "faux", message: { cle: "faux" }, explication: q.explication } };
  },
  finie: (j, e) => e.rang >= j.questions.length,
  vue(j, e) {
    const q = j.questions[e.rang];
    return { rang: e.rang, total: j.questions.length, etages: e.etages, question: q ? { texte: q.texte, choix: q.choix, eteints: e.essais } : null };
  },
  max: (j) => j.questions.length * 10,
  questions: (j) => j.questions.length,
  retenir: (j) => j.questions.at(-1)?.explication || null,
  accueil: (j, e) => (e.rang > 0 && e.rang < j.questions.length ? { cle: "question", valeurs: { rang: e.rang + 1, total: j.questions.length } } : null),
});

export const quiz = reglesQuestions("quiz", (source) => {
  const r = SCHEMAS.quiz.safeParse(source);
  return r.success ? { questions: r.data.lignes.map((l, i) => ({ id: source.lignes[i]!.id, texte: l.prompt, choix: l.choices, reponse: l.answer, explication: l.explanation })) } : null;
});
