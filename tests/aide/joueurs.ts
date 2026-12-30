import { bingo } from "@/jeux/bingo/regles";
import { CODES } from "@/jeux/carte/lieux";
import { carte } from "@/jeux/carte/regles";
import { cartes } from "@/jeux/cartes/regles";
import { BONUS } from "@/jeux/contenu/modeles";
import { enquete } from "@/jeux/enquete/regles";
import { frise } from "@/jeux/frise/regles";
import { mots } from "@/jeux/mots/regles";
import { trouverPartout } from "@/jeux/contenu/grille";
import { atelier } from "@/jeux/lettres/regles";
import { avancer, depart, type LigneSource, type Regles, type Rejeu, type Source } from "@/jeux/moteur";
import { paires } from "@/jeux/paires/regles";
import { phrase } from "@/jeux/phrase/regles";
import { calcul } from "@/jeux/calcul/regles";
import { quiz } from "@/jeux/quiz/regles";
import { tri } from "@/jeux/tri/regles";
import { trous } from "@/jeux/trous/regles";
import type { Jeu, Ligne } from "@/server/db/socle";

// Un joueur par jeu : il connaît les réponses (le contenu lu par le serveur) et dit le prochain geste. `faux` : il se trompe exprès.
// Sert aux tests des règles, aux parties contre la base et aux parcours dans le navigateur.

export type Geste = Record<string, unknown>;
interface Joueur {
  regles: Regles;
  juste: (j: never, e: never) => Geste;
  /** Un geste faux, tant qu'il en reste un à faire sur la question en cours. `null` : il ne peut plus que jouer juste. */
  faux: (j: never, e: never) => Geste | null;
}
const joueur = <J, E, G, V>(regles: Regles<J, E, G, V>, juste: (j: J, e: E) => Geste, faux: (j: J, e: E) => Geste | null): Joueur => ({ regles, juste, faux }) as unknown as Joueur;

const questions = (r: typeof quiz) =>
  joueur(
    r,
    (j, e) => ({ choix: j.questions[e.rang]!.reponse }),
    (j, e) => {
      const q = j.questions[e.rang]!;
      const reste = q.choix.find((c) => c !== q.reponse && !e.essais.includes(c));
      return reste ? { choix: reste } : { passer: true };
    },
  );

export const JOUEURS: Record<string, Joueur> = {
  quiz: questions(quiz),
  calcul: questions(calcul),
  tri: joueur(tri, (j, e) => ({ etal: j.produits[e.rang]!.etal }), (j, e) => (e.erreur ? null : { etal: j.etals.find((x) => x !== j.produits[e.rang]!.etal)! })),
  paires: joueur(
    paires,
    (j, e) => {
      const libres = j.cartes.map((_, i) => i).filter((i) => !e.gagnees.includes(i));
      const [o] = e.ouvertes.length === 2 ? [] : e.ouvertes;
      return { carte: o === undefined ? libres[0]! : libres.find((i) => i !== o && j.cartes[i]!.paire === j.cartes[o]!.paire)! };
    },
    (j, e) => {
      const libres = j.cartes.map((_, i) => i).filter((i) => !e.gagnees.includes(i));
      const [o] = e.ouvertes.length === 2 ? [] : e.ouvertes;
      if (libres.length < 4 || e.manquees.length >= j.paires.length - 1) return null;
      // D'abord voir toutes les cartes, puis se tromper en connaissance de cause.
      if (o === undefined) return { carte: libres.find((i) => !e.vues.includes(i)) ?? libres.find((i) => !e.manquees.includes(j.cartes[i]!.paire)) ?? libres[0]! };
      return { carte: libres.find((i) => i !== o && j.cartes[i]!.paire !== j.cartes[o]!.paire && !e.vues.includes(i)) ?? libres.find((i) => i !== o && j.cartes[i]!.paire !== j.cartes[o]!.paire)! };
    },
  ),
  lettres: joueur(
    atelier,
    (j, e) => ({ mot: j.mots[e.rang]!.mot }),
    (j, e) => (e.erreur ? null : { mot: j.mots[e.rang]!.tuiles.join("") }),
  ),
  bingo: joueur(
    bingo,
    (j, e) => (j.carte.includes(j.boules[e.rang]!.reponse) ? { coche: j.boules[e.rang]!.reponse } : { absente: true }),
    (j, e) => {
      const sorties = j.boules.slice(0, e.rang + 1).map((b) => b.reponse);
      const autre = j.carte.find((c) => c !== BONUS && !sorties.includes(c));
      return e.erreur || !autre ? null : { coche: autre };
    },
  ),
  cartes: joueur(cartes, (_, e) => (e.retournee ? { note: "trouve" } : { retourner: true }), (_, e) => (e.retournee ? { note: "oublie" } : { retourner: true })),
  trous: joueur(
    trous,
    (j, e) => {
      const trou = j.phrases.findIndex((_, k) => !e.faites.includes(k));
      return { trou, mot: j.phrases[trou]!.mot };
    },
    (j, e) => {
      const trou = j.phrases.findIndex((_, k) => !e.faites.includes(k));
      const mot = j.banque.find((m) => m !== j.phrases[trou]!.mot && !e.faites.some((k) => j.phrases[k]!.mot === m));
      return e.erreur || !mot ? null : { trou, mot };
    },
  ),
  frise: joueur(frise, (j) => ({ train: j.evenements.map((x) => x.texte) }), (j, e) => (e.essais ? null : { train: j.melange })),
  carte: joueur(
    carte,
    (j, e) => ({ lieu: j.lieux[e.rang]!.lieu }),
    (j, e) => (e.erreur ? null : { lieu: CODES.find((c) => !j.lieux.slice(0, e.rang + 1).some((x) => x.lieu === c))! }),
  ),
  enquete: joueur(
    enquete,
    (j, e) => (e.ouverts.length < j.indices.length ? { indice: j.indices.findIndex((_, k) => !e.ouverts.includes(k)) } : { accuser: j.solution }),
    (j, e) => (e.manque !== null || e.ouverts.length < j.indices.length ? null : { accuser: j.suspects.find((s) => s.nom !== j.solution)!.nom }),
  ),
  phrase: joueur(phrase, (j, e) => ({ mots: j.phrases[e.rang]!.reponse.split(" ") }), (j, e) => (e.erreur ? null : { mots: j.phrases[e.rang]!.mots })),
  mots: joueur(
    mots,
    (j, e) => {
      const mot = [...j.mots.map((m) => m.mot), ...j.bonus].find((m) => !e.trouves.some((x) => x.mot === m));
      if (!mot) return { finir: true };
      const cases = trouverPartout(j, mot)!;
      return { de: cases[0]!, a: cases.at(-1)! };
    },
    () => ({ de: 0, a: 1 }),
  ),
};

/** Un jeu du socle ou de la démonstration, tel que la base le rend. */
export const sourceDe = (x: Pick<Jeu, "contenu" | "lignes">): Source => ({
  contenu: x.contenu ?? {},
  lignes: (x.lignes as Ligne[]).map(([prompt, answer, explanation, choices], i): LigneSource => ({ id: `ligne-${i}`, prompt, answer, ...(explanation ? { explanation } : {}), ...(choices ? { choices } : {}) })),
});

/** Joue jusqu'au bout. `faux` : combien de gestes faux au plus avant de jouer juste. */
export function jouerTout(modele: string, source: Source, graine: string, o: { faux?: number; arret?: number } = {}): { gestes: Geste[]; partie: Rejeu<unknown>; j: unknown } {
  const { regles: r, juste, faux } = JOUEURS[modele]!;
  const j = r.lire(source, graine);
  if (!j) throw new Error(`${modele} : contenu injouable`);
  let p = depart(r, j);
  const gestes: Geste[] = [];
  let reste = o.faux ?? 0;
  while (!r.finie(j, p.etat) && gestes.length < (o.arret ?? 400)) {
    const f = reste > 0 ? faux(j as never, p.etat as never) : null;
    if (f) reste--;
    const g = f ?? juste(j as never, p.etat as never);
    const suite = avancer(r, j, p, g);
    if (!suite) throw new Error(`${modele} : geste refusé ${JSON.stringify(g)}`);
    gestes.push(g);
    p = suite.partie;
  }
  return { gestes, partie: p, j };
}
