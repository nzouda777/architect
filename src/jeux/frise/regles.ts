import { z } from "zod";
import { melanger } from "../contenu/modeles";
import { SCHEMAS } from "../contenu/schemas";
import { dire, pointsDe, type Regles, type TraceLiee } from "../moteur";

// Gare du temps : placer chaque événement dans un wagon, puis faire partir le train. Le départ corrige tous les wagons d'un coup :
// un geste, puis une ligne par wagon corrigé (`autres`). Les wagons justes restent, les autres se vident.
// Les dates ne sont pas dans la vue avant que leur wagon soit juste.

interface JeuFrise {
  /** Dans l'ordre du temps : le rang est le bon wagon. */
  evenements: { id: string; texte: string; date: string; explication?: string }[];
  /** L'ordre montré à l'élève. */
  melange: string[];
}
interface EtatFrise {
  /** Rangs déjà justes. */
  bons: number[];
  essais: number;
}
export interface VueFrise {
  fait: number;
  total: number;
  /** Tous les événements, mélangés. */
  evenements: string[];
  /** `null` : wagon à remplir. */
  wagons: ({ texte: string; date: string } | null)[];
}
/** `train` : les événements, wagon par wagon. */
const geste = z.strictObject({ train: z.array(z.string().min(1).max(120)).min(4).max(6) });

/** Les événements mélangés, jamais déjà dans l'ordre du temps. */
export function melangerFrise(l: readonly string[], graine: string): string[] {
  for (let i = 0; i < 20; i++) {
    const m = melanger(l, `${graine}:${i}`);
    if (m.some((x, k) => x !== l[k])) return m;
  }
  return [...l].reverse();
}

export const frise: Regles<JeuFrise, EtatFrise, z.infer<typeof geste>, VueFrise> = {
  modele: "frise",
  lire(source, graine) {
    const r = SCHEMAS.frise.safeParse(source);
    if (!r.success) return null;
    const evenements = r.data.lignes.map((l, i) => ({ id: source.lignes[i]!.id, texte: l.prompt, date: l.answer, explication: l.explanation }));
    return { evenements, melange: melangerFrise(evenements.map((x) => x.texte), graine) };
  },
  geste,
  delai: 600,
  humain: 1200,
  debut: () => ({ bons: [], essais: 0 }),
  jouer(j, e, { train }) {
    const l = j.evenements;
    // Chaque événement une fois, et les wagons déjà justes n'ont pas bougé.
    if (train.length !== l.length || l.some((x) => !train.includes(x.texte)) || e.bons.some((k) => train[k] !== l[k]!.texte)) return null;
    const premier = e.essais === 0;
    const autres = l.flatMap((x, k): TraceLiee[] => {
      if (e.bons.includes(k)) return [];
      const juste = train[k] === x.texte;
      return [{ genre: "reponse", ligne: x.id, juste, premier, points: juste ? pointsDe(premier) : 0, reponse: `wagon ${train.indexOf(x.texte) + 1}` }];
    });
    const bons = l.flatMap((x, k) => (train[k] === x.texte ? [k] : []));
    const tout = bons.length === l.length;
    return {
      etat: { bons, essais: e.essais + 1 },
      trace: { genre: "aide", ligne: null, juste: null, premier: false, points: 0 },
      autres,
      retour: { ton: tout ? "juste" : "faux", message: tout ? dire("friseBon") : dire("friseBilan", { nombre: bons.length }) },
    };
  },
  finie: (j, e) => e.bons.length >= j.evenements.length,
  vue: (j, e) => ({ fait: e.bons.length, total: j.evenements.length, evenements: j.melange, wagons: j.evenements.map((x, k) => (e.bons.includes(k) ? { texte: x.texte, date: x.date } : null)) }),
  max: (j) => j.evenements.length * 10,
  questions: (j) => j.evenements.length,
  retenir: (j) => j.evenements.findLast((x) => x.explication)?.explication ?? null,
};
