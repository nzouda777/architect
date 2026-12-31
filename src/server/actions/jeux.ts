"use server";

import { z } from "zod";
import { lieuClair, type EtatPartie, type GesteRefuse, type Lieu, type Refus } from "@/jeux/partie";
import { route } from "@/routes";
import { definirAction, versPage } from "@/server/acces/cadre";
import type { Tx } from "@/server/db";
import { abandonnerPartie, jouerGeste, maPartie, ouvrirPartie } from "@/server/jeux/parties";
import { suivre } from "@/server/jeux/suites";
import { limiter } from "@/server/securite/limiter";

// Les trois gestes d'une partie. Aucun ne reçoit de points : le navigateur dit ce que l'élève a touché, le serveur en déduit le reste.

const eleve = { genre: "eleve" } as const;
const lieu = z.strictObject({ modele: z.string().max(32), defi: z.uuid().optional(), jeu: z.uuid().optional(), equipe: z.uuid().optional(), tournoi: z.uuid().optional(), finale: z.literal(true).optional(), recommencer: z.boolean().optional() }).refine(lieuClair);

export const ouvrir = definirAction({
  nom: "jeux.ouvrir",
  acces: eleve,
  entree: lieu,
  operation: async ({ tx, qui, entree: { recommencer, ...l } }) => {
    const r = await ouvrirPartie(tx, qui, l as Lieu, recommencer);
    return r.etat === "pause" ? versPage(route("ElvPause")) : (r as EtatPartie | Refus);
  },
});

const laMienne = { champ: "partie", droit: (tx: Tx, id: string, qui: { eleveId: string }) => maPartie(tx, id, qui) };

export const jouer = definirAction({
  nom: "jeux.jouer",
  acces: eleve,
  ligne: laMienne,
  // Le geste est contrôlé par les règles du jeu, au champ près. Ici, seulement sa taille.
  entree: z.strictObject({ partie: z.uuid(), seq: z.int().min(0).max(2000), geste: z.record(z.string().max(20), z.unknown()).refine((g) => JSON.stringify(g).length <= 2000) }),
  operation: async ({ tx, qui, entree, ensuite }): Promise<EtatPartie | GesteRefuse | Refus> => {
    const { reponse, suite } = await jouerGeste(tx, qui, entree, async () => {
      const l = await limiter("partie.fin", { eleve: qui.eleveId });
      return l.autorise ? null : l.attendreSecondes * 1000;
    });
    if (suite && (suite.minutes || suite.finie)) ensuite(() => suivre(qui.eleveId, suite));
    return reponse;
  },
});

export const abandonner = definirAction({
  nom: "jeux.abandonner",
  acces: eleve,
  ligne: laMienne,
  entree: z.strictObject({ partie: z.uuid() }),
  operation: async ({ tx, qui, entree }) => ({ etat: (await abandonnerPartie(tx, qui, entree.partie)) ? ("abandonnee" as const) : ("deja_finie" as const) }),
});
