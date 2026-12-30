import { z } from "zod";
import { BONUS } from "../contenu/modeles";
import { SCHEMAS } from "../contenu/schemas";
import { dire, pointsDe, type Regles } from "../moteur";

// Fête du bingo : une boule à la fois, on cherche sa réponse sur la carte. « Je ne l'ai pas » est une bonne réponse quand elle n'y est pas.
// La partie finit après toutes les boules, comme dans la maquette, même si la ligne est faite avant.

interface JeuBingo {
  carte: string[];
  boules: { id: string; texte: string; reponse: string; explication?: string }[];
}
interface EtatBingo {
  rang: number;
  erreur: boolean;
}
export interface VueBingo {
  fait: number;
  total: number;
  /** `null` : toutes les boules sont sorties. */
  boule: string | null;
  /** Les réponses des boules d'avant. */
  sorties: string[];
  carte: { texte: string; coche: boolean }[];
  /** Cases qui manquent à la rangée la plus avancée. */
  reste: number;
}
/** `coche` : ce qui est écrit sur la case touchée. */
const geste = z.union([z.strictObject({ coche: z.string().min(1).max(24) }), z.strictObject({ absente: z.literal(true) })]);
const estCalcul = (texte: string) => /^[\d\s.,+×÷−*/()-]+$/.test(texte);

export const bingo: Regles<JeuBingo, EtatBingo, z.infer<typeof geste>, VueBingo> = {
  modele: "bingo",
  lire(source) {
    const r = SCHEMAS.bingo.safeParse(source);
    return r.success ? { carte: r.data.contenu.carte.map(String), boules: r.data.lignes.map((l, i) => ({ id: source.lignes[i]!.id, texte: l.prompt, reponse: l.answer, explication: l.explanation })) } : null;
  },
  geste,
  delai: 300,
  humain: 1500,
  debut: () => ({ rang: 0, erreur: false }),
  jouer(j, e, g) {
    const b = j.boules[e.rang];
    if (!b) return null;
    const ici = j.carte.includes(b.reponse);
    const calcul = estCalcul(b.texte);
    const [premier, valeurs] = [!e.erreur, { boule: b.texte }];
    const touchee = "coche" in g ? g.coche : null;
    // Une case déjà cochée, ou une case qui n'est pas sur cette carte.
    if (touchee !== null && (!j.carte.includes(touchee) || touchee === BONUS || j.boules.slice(0, e.rang).some((x) => x.reponse === touchee))) return null;
    if (touchee === null ? ici : touchee !== b.reponse) {
      const message = touchee === null ? dire(calcul ? "bouleLa" : "bouleLaMot", valeurs) : dire(calcul ? "boulePas" : "boulePasMot", { ...valeurs, valeur: touchee });
      return { etat: { ...e, erreur: true }, trace: { genre: "reponse", ligne: b.id, juste: false, premier, points: 0 }, retour: { ton: "faux", message, explication: b.explication } };
    }
    const cle = ici ? (calcul ? "bouleCochee" : "bouleCocheeMot") : calcul ? "bouleAbsente" : "bouleAbsenteMot";
    return { etat: { rang: e.rang + 1, erreur: false }, trace: { genre: "reponse", ligne: b.id, juste: true, premier, points: pointsDe(premier) }, retour: { ton: "juste", message: dire(cle, { ...valeurs, valeur: b.reponse }) } };
  },
  finie: (j, e) => e.rang >= j.boules.length,
  vue(j, e) {
    const sorties = j.boules.slice(0, e.rang).map((b) => b.reponse);
    // Un mot écrit sur plusieurs cases les coche toutes : sa boule ne sort qu'une fois.
    const carte = j.carte.map((texte) => ({ texte, coche: texte === BONUS || sorties.includes(texte) }));
    const reste = Math.min(...[0, 4, 8, 12].map((r) => carte.slice(r, r + 4).filter((c) => !c.coche).length));
    return { fait: e.rang, total: j.boules.length, boule: j.boules[e.rang]?.texte ?? null, sorties, carte, reste };
  },
  max: (j) => j.boules.length * 10,
  questions: (j) => j.boules.length,
  retenir: (j) => j.boules.findLast((b) => b.explication)?.explication ?? null,
};
