import { z } from "zod";
import { SCHEMAS } from "../contenu/schemas";
import { pointsDe, type Regles } from "../moteur";

// Marché du tri : un produit à la fois, on touche son étal. Une erreur garde le produit en main.

interface JeuTri {
  etals: string[];
  produits: { id: string; nom: string; etal: string; explication?: string }[];
}
interface EtatTri {
  rang: number;
  erreur: boolean;
}
export interface VueTri {
  etals: { nom: string; produits: string[] }[];
  /** Le seul produit envoyé : les suivants restent au serveur. */
  produit: string | null;
}
const geste = z.strictObject({ etal: z.string().min(1).max(80) });

export const tri: Regles<JeuTri, EtatTri, z.infer<typeof geste>, VueTri> = {
  modele: "tri",
  lire(source) {
    const r = SCHEMAS.tri.safeParse(source);
    return r.success ? { etals: r.data.contenu.etals, produits: r.data.lignes.map((l, i) => ({ id: source.lignes[i]!.id, nom: l.prompt, etal: l.answer, explication: l.explanation })) } : null;
  },
  geste,
  delai: 250,
  humain: 700,
  debut: () => ({ rang: 0, erreur: false }),
  jouer(j, e, { etal }) {
    const p = j.produits[e.rang];
    if (!p || !j.etals.includes(etal)) return null;
    const premier = !e.erreur;
    if (etal !== p.etal) return { etat: { ...e, erreur: true }, trace: { genre: "reponse", ligne: p.id, juste: false, premier, points: 0 }, retour: { ton: "faux", message: { cle: "pasIci", valeurs: { produit: p.nom } }, explication: p.explication } };
    return { etat: { rang: e.rang + 1, erreur: false }, trace: { genre: "reponse", ligne: p.id, juste: true, premier, points: pointsDe(premier) }, retour: { ton: "juste", message: { cle: "range" } } };
  },
  finie: (j, e) => e.rang >= j.produits.length,
  vue: (j, e) => ({ etals: j.etals.map((nom) => ({ nom, produits: j.produits.slice(0, e.rang).filter((p) => p.etal === nom).map((p) => p.nom) })), produit: j.produits[e.rang]?.nom ?? null }),
  max: (j) => j.produits.length * 10,
  questions: (j) => j.produits.length,
  retenir: (j) => j.produits.findLast((p) => p.explication)?.explication ?? null,
};
