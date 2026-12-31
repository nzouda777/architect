"use server";

import { z } from "zod";
import { definirAction } from "@/server/acces/cadre";
import { preparerPaquet, recevoir } from "@/server/jeux/hors-ligne";
import { suivre } from "@/server/jeux/suites";

const eleve = { genre: "eleve" } as const;
const JOUR = 86_400_000;

/** Les jeux à garder dans l'appareil, avec leurs billets. N'écrit rien. */
export const preparerHors = definirAction({
  nom: "hors.preparer",
  acces: eleve,
  entree: z.object({}),
  operation: ({ tx, qui }) => preparerPaquet(tx, qui),
});

/** Une partie jouée sans réseau. Sans points ni score : seulement les gestes. Un champ de trop fait refuser l'envoi. */
export const envoyerHors = definirAction({
  nom: "hors.envoyer",
  acces: eleve,
  entree: z.strictObject({
    billet: z.string().regex(/^[\w-]{20,400}$/),
    signature: z.string().regex(/^[\w-]{43}$/),
    debut: z.int().min(0).max(4_102_444_800_000),
    gestes: z
      .array(z.strictObject({ g: z.record(z.string().max(20), z.unknown()), t: z.int().min(0).max(8 * JOUR) }))
      .min(1)
      .max(2000)
      .refine((l) => JSON.stringify(l).length <= 300_000 && l.every((x, i) => i === 0 || x.t >= l[i - 1]!.t)),
  }),
  operation: async ({ tx, qui, entree, ensuite }) => {
    const { recue, suite } = await recevoir(tx, qui, entree);
    if (suite) ensuite(() => suivre(qui.eleveId, suite));
    return recue;
  },
});
