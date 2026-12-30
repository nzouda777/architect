import { z } from "zod";
import { SCHEMAS } from "../contenu/schemas";
import { dire, type Regles, type TraceLiee } from "../moteur";
import { lireIndice, simplesRangs } from "./indices";

// Musée des énigmes : ouvrir tous les indices, écarter ceux qu'ils excluent, puis accuser. Écarter reste dans la page : c'est un brouillon.
// Comme dans la maquette, l'enquête vaut 10 points par indice, et une mauvaise accusation, une ou plusieurs, en coûte 10 en tout.
// L'accusation juste écrit une ligne par indice (`autres`) : c'est leur recoupement qui est réussi.

interface JeuEnquete {
  indices: { id: string; texte: string }[];
  suspects: { nom: string; numero: number }[];
  solution: string;
  /** Les numéros ne sont que des rangs : on ne les montre pas, et ils ne contredisent rien. */
  rangs: boolean;
}
interface EtatEnquete {
  ouverts: number[];
  /** L'indice contredit par la première mauvaise accusation. */
  manque: number | null;
  resolue: boolean;
}
export interface VueEnquete {
  /** Indices ouverts. */
  fait: number;
  total: number;
  /** `null` : pas encore ouvert. */
  indices: (string | null)[];
  suspects: { nom: string; numero: number | null }[];
}
const geste = z.union([z.strictObject({ indice: z.int().min(0).max(3) }), z.strictObject({ accuser: z.string().min(1).max(40) })]);

export const enquete: Regles<JeuEnquete, EtatEnquete, z.infer<typeof geste>, VueEnquete> = {
  modele: "enquete",
  lire(source) {
    const r = SCHEMAS.enquete.safeParse(source);
    if (!r.success) return null;
    const { contenu, lignes } = r.data;
    // La base ne garde pas l'ordre des noms : ils se rangent par numéro.
    const suspects = Object.entries(contenu.suspects).map(([nom, numero]) => ({ nom, numero })).sort((a, b) => a.numero - b.numero);
    return { indices: lignes.map((l, i) => ({ id: source.lignes[i]!.id, texte: l.prompt })), suspects, solution: lignes[0]!.answer, rangs: simplesRangs(contenu.suspects) };
  },
  geste,
  delai: 300,
  humain: 2000,
  debut: () => ({ ouverts: [], manque: null, resolue: false }),
  jouer(j, e, g) {
    if ("indice" in g) {
      const x = j.indices[g.indice];
      if (!x || e.ouverts.includes(g.indice)) return null;
      return { etat: { ...e, ouverts: [...e.ouverts, g.indice] }, trace: { genre: "aide", ligne: x.id, juste: null, premier: false, points: 0 }, retour: { ton: "neutre", message: dire("dit", { texte: x.texte }) } };
    }
    const s = j.suspects.find((x) => x.nom === g.accuser);
    if (!s || e.ouverts.length < j.indices.length) return null;
    if (s.nom !== j.solution) {
      const contredit = j.rangs ? -1 : j.indices.findIndex((x) => lireIndice(x.texte)?.(s.numero) === false);
      const manque = e.manque ?? Math.max(0, contredit);
      const message = contredit < 0 ? dire("accuseNon", { nom: s.nom }) : dire("contredit", { nom: s.nom, numero: s.numero, indice: j.indices[contredit]!.texte });
      return { etat: { ...e, manque }, trace: { genre: "reponse", ligne: j.indices[Math.max(0, contredit)]!.id, juste: false, premier: e.manque === null, points: 0 }, retour: { ton: "faux", message } };
    }
    const autres = j.indices.map((x, k): TraceLiee => ({ genre: "reponse", ligne: x.id, juste: true, premier: k !== e.manque, points: k === e.manque ? 0 : 10, reponse: s.nom }));
    return { etat: { ...e, resolue: true }, trace: { genre: "aide", ligne: null, juste: null, premier: false, points: 0 }, autres, retour: { ton: "juste", message: dire("accuseOui", { nom: s.nom }) } };
  },
  finie: (_, e) => e.resolue,
  vue: (j, e) => ({ fait: e.ouverts.length, total: j.indices.length, indices: j.indices.map((x, k) => (e.ouverts.includes(k) ? x.texte : null)), suspects: j.suspects.map((s) => ({ nom: s.nom, numero: j.rangs ? null : s.numero })) }),
  max: (j) => j.indices.length * 10,
  questions: (j) => j.indices.length,
};
