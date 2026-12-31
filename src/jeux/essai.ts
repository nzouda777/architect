import { avancer, briquesDe, depart, rejouer, type Regles, type Rejeu, type Retour, type Source } from "./moteur";
import type { EtatPartie, GesteRefuse, Lieu } from "./partie";

// L'essai public : les vraies règles, jouées dans la page. Son contenu est public et rien n'est enregistré, donc rien n'est à protéger.
// Une vraie partie ne passe jamais ici : elle se corrige dans `src/server/jeux/`. Hors ligne (`Suivi`), la page joue avec les mêmes règles
// et note les gestes ; le serveur les rejoue ensuite, et lui seul compte.

/** Les règles d'un seul jeu, téléchargées quand on commence. */
const REGLES: Record<string, () => Promise<Regles>> = {
  mots: async () => (await import("./mots/regles")).mots as Regles,
  quiz: async () => (await import("./quiz/regles")).quiz as Regles,
  calcul: async () => (await import("./calcul/regles")).calcul as Regles,
  tri: async () => (await import("./tri/regles")).tri as Regles,
  paires: async () => (await import("./paires/regles")).paires as Regles,
  phrase: async () => (await import("./phrase/regles")).phrase as Regles,
  lettres: async () => (await import("./lettres/regles")).atelier as Regles,
  bingo: async () => (await import("./bingo/regles")).bingo as Regles,
  cartes: async () => (await import("./cartes/regles")).cartes as Regles,
  trous: async () => (await import("./trous/regles")).trous as Regles,
  frise: async () => (await import("./frise/regles")).frise as Regles,
  carte: async () => (await import("./carte/regles")).carte as Regles,
  enquete: async () => (await import("./enquete/regles")).enquete as Regles,
};
export const MODELES_ESSAI = Object.keys(REGLES);

type Rendu<R> = Promise<{ etat: "ok"; donnees: R }>;
export interface MoteurEssai {
  ouvrir: (d: Lieu & { recommencer?: boolean }) => Rendu<EtatPartie>;
  jouer: (d: { partie: string; seq: number; geste: unknown }) => Rendu<EtatPartie | GesteRefuse>;
}

/** Une partie hors ligne : sa graine est donnée, ses gestes sont gardés un par un, et elle se reprend. */
export interface Suivi {
  graine: string;
  gestes: readonly unknown[];
  /** Appelée avant de montrer le résultat : un appareil qui s'éteint ne perd rien. `[]` : la partie recommence. */
  noter: (gestes: readonly unknown[], finie: boolean) => Promise<void>;
}
const patienter = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function creerEssai(modele: string, source: Source, suivi?: Suivi): MoteurEssai {
  let gestes = [...(suivi?.gestes ?? [])];
  let dernier = 0;
  let ici: { r: Regles; j: unknown; id: string; p: Rejeu<unknown> } | null = null;
  const montrer = (retour: Retour | null): EtatPartie => {
    const { r, j, id, p } = ici!;
    const finie = r.finie(j, p.etat);
    return { etat: finie ? "finie" : "en_cours", partie: id, modele, seq: p.gestes, points: p.points, vue: r.vue(j, p.etat), retour, accueil: r.accueil?.(j, p.etat) ?? null, fin: finie ? { max: r.max(j), briques: briquesDe(p.points), retenir: r.retenir?.(j, p.etat) ?? null, libre: true } : null };
  };
  return {
    async ouvrir(d) {
      const r = await REGLES[modele]!();
      const id = suivi?.graine ?? String(Math.random()).slice(2);
      const j = r.lire(source, id);
      if (j === null) throw new Error("Essai injouable");
      if (d.recommencer) gestes = [];
      const p = suivi ? rejouer(r, j, gestes) : depart(r, j);
      if (!p) throw new Error("Partie illisible");
      if (suivi && d.recommencer) await suivi.noter([], false);
      ici = { r, j, id, p };
      return { etat: "ok", donnees: montrer(null) };
    },
    async jouer({ partie, seq, geste }) {
      if (!ici || ici.id !== partie || ici.p.gestes !== seq) return { etat: "ok", donnees: { etat: "impossible" } };
      const suite = avancer(ici.r, ici.j, ici.p, geste);
      if (!suite) return { etat: "ok", donnees: { etat: "impossible" } };
      if (suivi) {
        // Le même rythme qu'en ligne : une main honnête n'a jamais l'air trop rapide.
        const reste = gestes.length ? ici.r.delai + 20 - (Date.now() - dernier) : 0;
        if (reste > 0) await patienter(reste);
        const suivants = [...gestes, geste];
        await suivi.noter(suivants, ici.r.finie(ici.j, suite.partie.etat));
        [gestes, dernier] = [suivants, Date.now()];
      }
      ici.p = suite.partie;
      return { etat: "ok", donnees: montrer(suite.coup.retour) };
    },
  };
}
