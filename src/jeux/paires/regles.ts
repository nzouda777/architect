import { z } from "zod";
import { melanger } from "../contenu/modeles";
import { SCHEMAS } from "../contenu/schemas";
import type { Regles } from "../moteur";

// Ferme des paires : deux cartes à la fois. Le texte d'une carte cachée ne quitte pas le serveur : chaque carte retournée est un geste.
// Une paire vaut toujours 10 points, comme dans la maquette : retourner une carte inconnue n'est pas une erreur.
// Pour l'enseignant, c'est une erreur quand l'élève avait déjà vu la bonne carte.

interface JeuPaires {
  paires: { id: string; a: string; b: string }[];
  /** Rang de la paire, et son côté. */
  cartes: { paire: number; nom: string }[];
}
interface EtatPaires {
  ouvertes: number[];
  gagnees: number[];
  vues: number[];
  /** Paires manquées alors que l'élève avait vu les deux cartes. */
  manquees: number[];
}
export interface VuePaires {
  /** `null` : carte cachée. */
  cartes: (string | null)[];
  ouvertes: number[];
  gagnees: number[];
}
const geste = z.strictObject({ carte: z.int().min(0).max(63) });
const plus = (l: readonly number[], ...n: number[]) => [...new Set([...l, ...n])];

export const paires: Regles<JeuPaires, EtatPaires, z.infer<typeof geste>, VuePaires> = {
  modele: "paires",
  lire(source, graine) {
    const r = SCHEMAS.paires.safeParse(source);
    if (!r.success) return null;
    const l = r.data.lignes.map((x, i) => ({ id: source.lignes[i]!.id, a: x.prompt, b: x.answer }));
    return { paires: l, cartes: melanger(l.flatMap((p, paire) => [{ paire, nom: p.a }, { paire, nom: p.b }]), graine) };
  },
  geste,
  delai: 120,
  humain: 600,
  debut: () => ({ ouvertes: [], gagnees: [], vues: [], manquees: [] }),
  jouer(j, e, { carte: n }) {
    const carte = j.cartes[n];
    const ouvertes = e.ouvertes.length === 2 ? [] : e.ouvertes;
    if (!carte || e.gagnees.includes(n) || ouvertes.includes(n)) return null;
    const [premiere] = ouvertes;
    if (premiere === undefined) return { etat: { ...e, ouvertes: [n], vues: plus(e.vues, n) }, trace: { genre: "aide", ligne: null, juste: null, premier: false, points: 0 }, retour: { ton: "neutre", message: { cle: "cherche" } } };
    const depuis = j.cartes[premiere]!;
    const paire = j.paires[depuis.paire]!;
    const premier = !e.manquees.includes(depuis.paire);
    const valeurs = { a: depuis.nom, b: carte.nom };
    if (depuis.paire === carte.paire) {
      return { etat: { ...e, ouvertes: [], gagnees: [...e.gagnees, premiere, n], vues: plus(e.vues, n) }, trace: { genre: "reponse", ligne: paire.id, juste: true, premier, points: 10 }, retour: { ton: "juste", message: { cle: "reunie", valeurs } } };
    }
    const soeur = j.cartes.findIndex((c, i) => i !== premiere && c.paire === depuis.paire);
    const connue = e.vues.includes(soeur);
    return {
      etat: { ...e, ouvertes: [premiere, n], vues: plus(e.vues, n), manquees: connue ? plus(e.manquees, depuis.paire) : e.manquees },
      trace: connue ? { genre: "reponse", ligne: paire.id, juste: false, premier, points: 0 } : { genre: "aide", ligne: null, juste: null, premier: false, points: 0 },
      retour: { ton: "faux", message: { cle: "pasEnsemble", valeurs } },
    };
  },
  finie: (j, e) => e.gagnees.length === j.cartes.length,
  vue: (j, e) => ({ cartes: j.cartes.map((c, i) => (e.gagnees.includes(i) || e.ouvertes.includes(i) ? c.nom : null)), ouvertes: e.ouvertes, gagnees: e.gagnees }),
  max: (j) => j.paires.length * 10,
  questions: (j) => j.paires.length,
  accueil: (_, e) => (e.ouvertes.length === 1 ? { cle: "cherche" } : null),
};
