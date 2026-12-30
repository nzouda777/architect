import { hasard, melanger } from "../contenu/modeles";
import { SCHEMAS } from "../contenu/schemas";
import { reglesQuestions } from "../quiz/regles";

/** Deux erreurs plausibles, jamais égales à la réponse : même en fractions, 2/4 n'est pas proposé à côté de 1/2. */
export function leurres(reponse: string, autres: readonly string[], graine: string): string[] {
  const valeur = (s: string) => {
    const m = /^(-?\d+(?:[.,]\d+)?)(?:\/(\d+))?$/.exec(s.replace(/[\s  ]/g, "").replace("−", "-"));
    return m ? Number(m[1]!.replace(",", ".")) / Number(m[2] ?? 1) : null;
  };
  const pris = new Set([reponse]);
  const valeurs = new Set([valeur(reponse)]);
  const garder = (l: readonly string[]) => {
    const bons: string[] = [];
    for (const x of l) {
      const v = valeur(x);
      if (pris.has(x) || (v !== null && valeurs.has(v))) continue;
      pris.add(x);
      if (v !== null) valeurs.add(v);
      bons.push(x);
    }
    return bons;
  };
  const tirage = hasard(graine);
  const f = /^(\d+)\/(\d+)$/.exec(reponse);
  const n = /^\d+$/.test(reponse) ? Number(reponse) : null;
  // Fractions : additionner aussi les dénominateurs, ou se tromper d'une part. Nombres : une unité ou une dizaine de travers.
  if (f) return garder([`${f[1]}/${Number(f[2]) * 2}`, `${Number(f[1]) + 1}/${f[2]}`, `${f[1]}/${Number(f[2]) + 1}`]).slice(0, 2);
  if (n !== null) return garder((tirage() < 0.5 ? [n + 10, n - 1, n - 10, n + 1, n + 2] : [n - 10, n + 1, n + 10, n + 2, n + 3]).filter((x) => x >= 0).map(String)).slice(0, 2);
  return garder(melanger(autres, graine)).slice(0, 2);
}

/** Tour de calcul. Un jeu écrit sans choix en reçoit trois : la réponse et deux erreurs plausibles. */
export const calcul = reglesQuestions("calcul", (source, graine) => {
  const r = SCHEMAS.calcul.safeParse(source);
  if (!r.success) return null;
  const { lignes } = r.data;
  const questions = lignes.map((l, i) => {
    const cle = `${graine}:${i}`;
    const choix = l.choices ?? melanger([l.answer, ...leurres(l.answer, lignes.map((x) => x.answer), cle)], cle);
    return { id: source.lignes[i]!.id, texte: l.prompt, choix, reponse: l.answer, explication: l.explanation };
  });
  return questions.every((q) => q.choix.length >= 2) ? { questions } : null;
});
