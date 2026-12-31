import { z } from "zod";
import { melanger } from "../contenu/modeles";
import { SCHEMAS } from "../contenu/schemas";
import { dire, pointsDe, type Regles } from "../moteur";

// Atelier des lettres : accrocher les lettres dans l'ordre du mot. Poser et retirer une lettre reste dans la page ; le mot complet se corrige ici.
// Après une erreur, les premières lettres justes restent posées. « Poser une lettre pour moi » en donne une de plus et vaut un indice.

interface JeuLettres {
  mots: { id: string; mot: string; indice: string; tuiles: string[]; explication?: string }[];
}
interface EtatLettres {
  rang: number;
  erreur: boolean;
  /** Combien de lettres du début sont justes et restent posées. */
  debut: number;
}
export interface VueLettres {
  fait: number;
  total: number;
  indice: string | null;
  tuiles: string[];
  /** Les premières lettres, déjà trouvées ou données. */
  debut: string;
}
const lettres = z.string().max(12);
/** `mot` : toutes les lettres posées. `aide` : celles posées quand l'élève demande une lettre. */
const geste = z.union([z.strictObject({ mot: lettres.min(1) }), z.strictObject({ aide: lettres })]);

/** Les lettres mélangées, jamais déjà dans l'ordre. */
export function melangerLettres(mot: string, graine: string): string[] {
  const l = [...mot];
  for (let i = 0; i < 20; i++) {
    const m = melanger(l, `${graine}:${i}`);
    if (m.join("") !== mot) return m;
  }
  return l.reverse();
}
/** Vrai si toutes ces lettres sont sur les tuiles, chacune une fois au plus. */
const posables = (tuiles: readonly string[], posees: readonly string[]) => {
  const libres = [...tuiles];
  return posees.every((l) => {
    const i = libres.indexOf(l);
    if (i >= 0) libres.splice(i, 1);
    return i >= 0;
  });
};
const communes = (mot: string, posees: readonly string[]) => {
  let n = 0;
  while (n < posees.length && posees[n] === mot[n]) n++;
  return n;
};
const bas = (mot: string) => mot.toLocaleLowerCase("fr-CA");

export const atelier: Regles<JeuLettres, EtatLettres, z.infer<typeof geste>, VueLettres> = {
  modele: "lettres",
  lire(source, graine) {
    const r = SCHEMAS.lettres.safeParse(source);
    return r.success ? { mots: r.data.lignes.map((l, i) => ({ id: source.lignes[i]!.id, mot: l.answer, indice: l.prompt, tuiles: melangerLettres(l.answer, `${graine}:${i}`), explication: l.explanation })) } : null;
  },
  geste,
  delai: 300,
  humain: 2000,
  debut: () => ({ rang: 0, erreur: false, debut: 0 }),
  jouer(j, e, g) {
    const m = j.mots[e.rang];
    if (!m) return null;
    const posees = [..."mot" in g ? g.mot : g.aide];
    if (!posables(m.tuiles, posees)) return null;
    const suivant = { rang: e.rang + 1, erreur: false, debut: 0 };
    const juste = communes(m.mot, posees);
    if ("aide" in g) {
      if (posees.length >= m.mot.length) return null;
      const debut = juste + 1;
      if (debut === m.mot.length) return { etat: suivant, trace: { genre: "reponse", ligne: m.id, juste: true, premier: false, points: 5 }, retour: { ton: "juste", message: dire("lettresDonne", { mot: bas(m.mot) }) } };
      return { etat: { ...e, erreur: true, debut }, trace: { genre: "indice", ligne: m.id, juste: null, premier: false, points: 0 }, retour: { ton: "neutre", message: dire("lettrePosee", { lettre: m.mot[juste]! }) } };
    }
    if (posees.length !== m.mot.length) return null;
    const premier = !e.erreur;
    if (juste === m.mot.length) return { etat: suivant, trace: { genre: "reponse", ligne: m.id, juste: true, premier, points: pointsDe(premier) }, retour: { ton: "juste", message: dire("lettresBon", { mot: bas(m.mot) }) } };
    return { etat: { ...e, erreur: true, debut: juste }, trace: { genre: "reponse", ligne: m.id, juste: false, premier, points: 0 }, retour: { ton: "faux", message: dire("lettresDebut", { nombre: juste, premiere: m.mot[0]! }) } };
  },
  finie: (j, e) => e.rang >= j.mots.length,
  vue(j, e) {
    const m = j.mots[e.rang];
    return { fait: e.rang, total: j.mots.length, indice: m?.indice ?? null, tuiles: m?.tuiles ?? [], debut: m?.mot.slice(0, e.debut) ?? "" };
  },
  max: (j) => j.mots.length * 10,
  questions: (j) => j.mots.length,
  retenir: (j) => j.mots.findLast((m) => m.explication)?.explication ?? null,
  accueil: (j, e) => (e.rang > 0 && e.rang < j.mots.length ? { cle: "motRang", valeurs: { rang: e.rang + 1, total: j.mots.length } } : null),
};
