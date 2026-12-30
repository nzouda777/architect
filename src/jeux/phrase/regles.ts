import { z } from "zod";
import { melanger } from "../contenu/modeles";
import { SCHEMAS } from "../contenu/schemas";
import { pointsDe, type Regles } from "../moteur";

// Pont des phrases : poser les mots dans l'ordre, puis traverser. Poser et retirer un mot reste dans la page ; seule la traversée compte.

interface JeuPhrase {
  phrases: { id: string; mots: string[]; reponse: string; explication?: string }[];
}
interface EtatPhrase {
  rang: number;
  erreur: boolean;
}
export interface VuePhrase {
  rang: number;
  total: number;
  mots: string[];
}
/** Les mots posés, dans l'ordre. Deux mots pareils s'échangent : seul le texte compte. */
const geste = z.strictObject({ mots: z.array(z.string().min(1).max(40)).max(20) });

/** Mots mélangés, jamais déjà dans l'ordre. */
export function melangerPhrase(phrase: string, graine: string): string[] {
  const mots = phrase.split(" ");
  for (let i = 0; i < 20; i++) {
    const m = melanger(mots, `${graine}:${i}`);
    if (m.join(" ") !== phrase) return m;
  }
  return [...mots.slice(1), mots[0]!];
}

export const phrase: Regles<JeuPhrase, EtatPhrase, z.infer<typeof geste>, VuePhrase> = {
  modele: "phrase",
  lire(source, graine) {
    const r = SCHEMAS.phrase.safeParse(source);
    return r.success ? { phrases: r.data.lignes.map((l, i) => ({ id: source.lignes[i]!.id, mots: melangerPhrase(l.answer, `${graine}:${i}`), reponse: l.answer, explication: l.explanation })) } : null;
  },
  geste,
  delai: 400,
  humain: 2500,
  debut: () => ({ rang: 0, erreur: false }),
  jouer(j, e, g) {
    const p = j.phrases[e.rang];
    if (!p) return null;
    const libres = [...p.mots];
    for (const m of g.mots) {
      const i = libres.indexOf(m);
      if (i < 0) return null;
      libres.splice(i, 1);
    }
    const premier = !e.erreur;
    if (g.mots.join(" ") !== p.reponse) return { etat: { ...e, erreur: true }, trace: { genre: "reponse", ligne: p.id, juste: false, premier, points: 0 }, retour: { ton: "faux", message: { cle: libres.length ? "resteMots" : "tremble" }, explication: libres.length ? undefined : p.explication } };
    return { etat: { rang: e.rang + 1, erreur: false }, trace: { genre: "reponse", ligne: p.id, juste: true, premier, points: pointsDe(premier) }, retour: { ton: "juste", message: { cle: "phraseSuivante" } } };
  },
  finie: (j, e) => e.rang >= j.phrases.length,
  vue: (j, e) => ({ rang: e.rang, total: j.phrases.length, mots: j.phrases[e.rang]?.mots ?? [] }),
  max: (j) => j.phrases.length * 10,
  questions: (j) => j.phrases.length,
  retenir: (j) => j.phrases.findLast((p) => p.explication)?.explication ?? null,
};
