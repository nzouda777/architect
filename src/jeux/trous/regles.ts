import { z } from "zod";
import { melanger } from "../contenu/modeles";
import { SCHEMAS } from "../contenu/schemas";
import { dire, pointsDe, type Regles } from "../moteur";

// Grand livre de la mer : choisir un trou, puis son mot dans la banque. L'élève prend les phrases dans l'ordre qu'il veut.

interface JeuTrous {
  phrases: { id: string; avant: string; apres: string; mot: string; explication?: string }[];
  banque: string[];
}
interface EtatTrous {
  /** Rangs des phrases complétées, dans l'ordre où elles l'ont été. */
  faites: number[];
  /** Une erreur sur la phrase cherchée en ce moment : elle suit l'élève, comme dans la maquette, jusqu'à la prochaine bonne réponse. */
  erreur: boolean;
}
export interface VueTrous {
  fait: number;
  total: number;
  phrases: { avant: string; apres: string; mot: string | null }[];
  banque: { mot: string; place: boolean }[];
}
const geste = z.strictObject({ trou: z.int().min(0).max(7), mot: z.string().min(1).max(40) });

export const trous: Regles<JeuTrous, EtatTrous, z.infer<typeof geste>, VueTrous> = {
  modele: "trous",
  lire(source, graine) {
    const r = SCHEMAS.trous.safeParse(source);
    if (!r.success) return null;
    const phrases = r.data.lignes.map((l, i) => {
      const [avant = "", apres = ""] = l.prompt.split(/_{3,}/);
      return { id: source.lignes[i]!.id, avant, apres, mot: l.answer, explication: l.explanation };
    });
    return { phrases, banque: melanger([...phrases.map((p) => p.mot), ...(r.data.contenu.intrus ?? [])], graine) };
  },
  geste,
  delai: 300,
  humain: 1500,
  debut: () => ({ faites: [], erreur: false }),
  jouer(j, e, { trou, mot }) {
    const p = j.phrases[trou];
    if (!p || e.faites.includes(trou) || !j.banque.includes(mot) || e.faites.some((k) => j.phrases[k]!.mot === mot)) return null;
    const premier = !e.erreur;
    if (mot !== p.mot) return { etat: { ...e, erreur: true }, trace: { genre: "reponse", ligne: p.id, juste: false, premier, points: 0 }, retour: { ton: "faux", message: dire("trouPas", { mot }) } };
    return { etat: { faites: [...e.faites, trou], erreur: false }, trace: { genre: "reponse", ligne: p.id, juste: true, premier, points: pointsDe(premier) }, retour: { ton: "juste", message: dire(p.explication ? "trouOui" : "trouBon"), explication: p.explication } };
  },
  finie: (j, e) => e.faites.length >= j.phrases.length,
  vue(j, e) {
    const places = new Set(e.faites.map((k) => j.phrases[k]!.mot));
    return { fait: e.faites.length, total: j.phrases.length, phrases: j.phrases.map((p, k) => ({ avant: p.avant, apres: p.apres, mot: e.faites.includes(k) ? p.mot : null })), banque: j.banque.map((mot) => ({ mot, place: places.has(mot) })) };
  },
  max: (j) => j.phrases.length * 10,
  questions: (j) => j.phrases.length,
  retenir: (j) => j.phrases.findLast((p) => p.explication)?.explication ?? null,
};
