import { z } from "zod";
import { ligneDroite, trouverPartout } from "../contenu/grille";
import { SCHEMAS } from "../contenu/schemas";
import { pointsDe, type Regles } from "../moteur";

// Forêt des mots : toucher la première puis la dernière lettre. 10 points par mot du thème, 5 par mot hors thème présent, cinq bonus au plus.
// Un jeu avec des indices cache ses mots : l'élève lit l'indice, trouve le mot, puis le cherche. « Montrer le mot » vaut un indice : 5 points.
// Le navigateur envoie deux cases. Le serveur lit lui-même les lettres entre les deux : on ne peut pas annoncer un mot.

export const BONUS_MAX = 5;
interface JeuMots {
  grille: string;
  colonnes: number;
  mots: { id: string; mot: string; indice: string | null }[];
  bonus: string[];
}
interface EtatMots {
  trouves: { mot: string; cases: number[]; bonus: boolean }[];
  /** Mots montrés à la demande de l'élève. */
  montres: string[];
  /** L'élève a tout du thème et choisit de s'arrêter sans chercher les bonus. */
  arret: boolean;
}
export interface VueMots {
  grille: string;
  colonnes: number;
  /** `mot` : `null` tant qu'il faut le deviner avec son indice. */
  mots: { mot: string | null; indice: string | null; lettres: number; trouve: boolean }[];
  /** Combien de mots bonus existent, sans les dire. */
  bonus: number;
  theme: number[];
  extra: number[];
  /** Tout le thème est trouvé : l'élève peut finir. */
  peutFinir: boolean;
}
const geste = z.union([z.strictObject({ montrer: z.int().min(0).max(63) }), z.strictObject({ de: z.int().min(0).max(195), a: z.int().min(0).max(195) }), z.strictObject({ finir: z.literal(true) })]);
const bonusPossibles = (j: JeuMots) => Math.min(BONUS_MAX, j.bonus.length);
const themeFait = (j: JeuMots, e: EtatMots) => j.mots.every((m) => e.trouves.some((x) => x.mot === m.mot));
const rien = { genre: "aide", ligne: null, juste: null, premier: false, points: 0 } as const;

export const mots: Regles<JeuMots, EtatMots, z.infer<typeof geste>, VueMots> = {
  modele: "mots",
  lire(source) {
    const r = SCHEMAS.mots.safeParse(source);
    if (!r.success) return null;
    const { contenu: c, lignes } = r.data;
    const theme = new Set(lignes.map((l) => l.answer));
    const bonus = [...new Set(c.bonus ?? [])].filter((m) => /^[A-Z]{3,10}$/.test(m) && !theme.has(m) && trouverPartout(c, m));
    return { grille: c.grille, colonnes: c.colonnes, bonus, mots: lignes.map((l, i) => ({ id: source.lignes[i]!.id, mot: l.answer, indice: l.prompt === l.answer ? null : l.prompt })) };
  },
  geste,
  delai: 250,
  humain: 1000,
  debut: () => ({ trouves: [], montres: [], arret: false }),
  jouer(j, e, g) {
    if ("finir" in g) return themeFait(j, e) ? { etat: { ...e, arret: true }, trace: rien, retour: { ton: "neutre", message: { cle: "fin" } } } : null;
    if ("montrer" in g) {
      const m = j.mots[g.montrer];
      if (!m || m.indice === null || e.montres.includes(m.mot) || e.trouves.some((x) => x.mot === m.mot)) return null;
      return { etat: { ...e, montres: [...e.montres, m.mot] }, trace: { genre: "indice", ligne: m.id, juste: null, premier: false, points: 0 }, retour: { ton: "neutre", message: { cle: "motMontre", valeurs: { mot: m.mot } } } };
    }
    if (g.de >= j.grille.length || g.a >= j.grille.length) return null;
    const cases = ligneDroite(j, g.de, g.a);
    const lu = (cases ?? []).map((n) => j.grille[n]).join("");
    const envers = [...lu].reverse().join("");
    const theme = j.mots.find((m) => m.mot === lu || m.mot === envers);
    const mot = theme?.mot ?? j.bonus.find((m) => m === lu || m === envers);
    if (!mot || !cases) return { etat: e, trace: rien, retour: { ton: "faux", message: { cle: "pasDeMot" } } };
    if (e.trouves.some((x) => x.mot === mot)) return { etat: e, trace: rien, retour: { ton: "neutre", message: { cle: "dejaTrouve", valeurs: { mot } } } };
    if (!theme && e.trouves.filter((x) => x.bonus).length >= BONUS_MAX) return { etat: e, trace: rien, retour: { ton: "neutre", message: { cle: "assezDeBonus", valeurs: { mot } } } };
    const premier = !e.montres.includes(mot);
    return {
      etat: { ...e, trouves: [...e.trouves, { mot, cases, bonus: !theme }] },
      trace: theme ? { genre: "reponse", ligne: theme.id, juste: true, premier, points: pointsDe(premier) } : { genre: "bonus", ligne: null, juste: true, premier: true, points: 5 },
      retour: { ton: "juste", message: { cle: theme ? "motTrouve" : "motBonus", valeurs: { mot } } },
    };
  },
  finie: (j, e) => themeFait(j, e) && (e.arret || e.trouves.filter((x) => x.bonus).length >= bonusPossibles(j)),
  vue(j, e) {
    const de = (bonus: boolean) => [...new Set(e.trouves.filter((x) => x.bonus === bonus).flatMap((x) => x.cases))].sort((a, b) => a - b);
    return { grille: j.grille, colonnes: j.colonnes, bonus: bonusPossibles(j), mots: j.mots.map(({ mot, indice }) => {
      const trouve = e.trouves.some((x) => x.mot === mot);
      return { mot: indice === null || trouve || e.montres.includes(mot) ? mot : null, indice, lettres: mot.length, trouve };
    }), theme: de(false), extra: de(true), peutFinir: themeFait(j, e) };
  },
  max: (j) => j.mots.length * 10 + bonusPossibles(j) * 5,
  questions: (j) => j.mots.length,
  accueil: (j, e) => (themeFait(j, e) ? { cle: "themeFait" } : null),
};
