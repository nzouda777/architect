import { z } from "zod";
import { SCHEMAS } from "../contenu/schemas";
import { dire, pointsDe, type Regles } from "../moteur";
import { CODES, direction, LIEUX, nomSeul, type Lieu } from "./lieux";

// Baie des cartes : lire le nom et l'indice, toucher la province ou le territoire. Une erreur dit où l'on est et de quel côté chercher.

interface JeuCarte {
  lieux: { id: string; lieu: Lieu; indice: string; explication?: string }[];
}
interface EtatCarte {
  rang: number;
  erreur: boolean;
}
export interface VueCarte {
  fait: number;
  total: number;
  /** Le nom à trouver. Son code, qui est aussi celui du tracé, reste au serveur. */
  cible: string | null;
  indice: string | null;
  trouves: Lieu[];
  /** Un des lieux du jeu est trop petit pour un doigt : la carte propose de s'approcher. */
  petits: boolean;
}
const geste = z.strictObject({ lieu: z.enum(CODES) });
const PETITS: readonly Lieu[] = ["NB", "NS", "PE"];

export const carte: Regles<JeuCarte, EtatCarte, z.infer<typeof geste>, VueCarte> = {
  modele: "carte",
  lire(source) {
    const r = SCHEMAS.carte.safeParse(source);
    return r.success ? { lieux: r.data.lignes.map((l, i) => ({ id: source.lignes[i]!.id, lieu: l.answer, indice: l.prompt, explication: l.explanation })) } : null;
  },
  geste,
  delai: 300,
  humain: 1200,
  debut: () => ({ rang: 0, erreur: false }),
  jouer(j, e, { lieu }) {
    const q = j.lieux[e.rang];
    if (!q || j.lieux.slice(0, e.rang).some((x) => x.lieu === lieu)) return null;
    const premier = !e.erreur;
    const { nom } = LIEUX[lieu];
    if (lieu !== q.lieu) return { etat: { ...e, erreur: true }, trace: { genre: "reponse", ligne: q.id, juste: false, premier, points: 0 }, retour: { ton: "faux", message: dire("lieuPas", { lieu: nom, vers: direction(lieu, q.lieu) }) } };
    return { etat: { rang: e.rang + 1, erreur: false }, trace: { genre: "reponse", ligne: q.id, juste: true, premier, points: pointsDe(premier) }, retour: { ton: "juste", message: dire("lieuBon", { lieu: nom }), explication: q.explication } };
  },
  finie: (j, e) => e.rang >= j.lieux.length,
  vue(j, e) {
    const q = j.lieux[e.rang];
    return { fait: e.rang, total: j.lieux.length, cible: q ? nomSeul(q.lieu) : null, indice: q?.indice ?? null, trouves: j.lieux.slice(0, e.rang).map((x) => x.lieu), petits: j.lieux.some((x) => PETITS.includes(x.lieu)) };
  },
  max: (j) => j.lieux.length * 10,
  questions: (j) => j.lieux.length,
  retenir: (j) => j.lieux.findLast((x) => x.explication)?.explication ?? null,
};
