import { creerEssai, type MoteurEssai } from "../essai";
import { garderPartie } from "./magasin";
import type { GesteDate, JeuGarde, PartieGardee } from "./paquet";

/** Une partie sans réseau : chaque geste est gardé dans l'appareil, avec son moment, avant de s'afficher. */
export function partieHors(jeu: JeuGarde, cle: string, avant?: PartieGardee): MoteurEssai {
  let debut = avant?.debut ?? 0;
  let gestes: GesteDate[] = avant?.gestes ?? [];
  const moteur = creerEssai(jeu.modele, jeu.source, {
    graine: jeu.partie,
    gestes: gestes.map((x) => x.g),
    noter: async (l, finie) => {
      if (!l.length) [gestes, debut] = [[], Date.now()];
      // L'horloge de l'appareil peut reculer. Les moments, jamais.
      else gestes = [...gestes, { g: l.at(-1), t: Math.max(gestes.at(-1)?.t ?? 0, Date.now() - debut) }];
      await garderPartie({ partie: jeu.partie, cle, defi: jeu.defi, billet: jeu.billet, signature: jeu.signature, debut, gestes, finie });
    },
  });
  return {
    ouvrir: (d) => {
      debut ||= Date.now();
      return moteur.ouvrir(d);
    },
    jouer: moteur.jouer,
  };
}
