"use server";

import { z } from "zod";
import { definirAction, type QuiAdulte } from "@/server/acces/cadre";
import type { Tx } from "@/server/db";
import { estInscrit, signalerFinaliste, trouver } from "@/server/eleve/tournois";
import { contester, monInscriptionRefusee } from "@/server/fam/tournois";

const eleve = { genre: "eleve" } as const;

export const trouverTournoi = definirAction({
  nom: "tournoi.trouver",
  acces: eleve,
  entree: z.object({}),
  operation: ({ tx, qui }) => trouver(tx, qui),
});

export const direPrete = definirAction({
  nom: "tournoi.direPrete",
  acces: eleve,
  ligne: { champ: "tournoi", droit: (tx, id, qui) => estInscrit(tx, id, qui) },
  entree: z.strictObject({ tournoi: z.uuid() }),
  operation: async ({ tx, qui, entree }) => ({ etat: (await signalerFinaliste(tx, qui, entree.tournoi)) ? ("note" as const) : ("ferme" as const) }),
});

const motif = z.string().transform((v) => v.replace(/\r\n?/g, "\n").replace(/[^\P{C}\n]/gu, "").trim()).pipe(z.string().min(10).max(1000));
/** Un parent demande qu'une personne regarde de nouveau. L'enfant ne peut pas le faire lui-même : la base demande un adulte. */
export const contesterScore = definirAction({
  nom: "tournoi.contester",
  acces: { genre: "adulte", espace: "famille" },
  ligne: { champ: "inscription", droit: (tx: Tx, id: string) => monInscriptionRefusee(tx, id) },
  entree: z.object({ inscription: z.uuid(), motif }),
  limite: { action: "compte.sensible", cles: ({ qui }: { qui: QuiAdulte }) => ({ compte: qui.userId }) },
  operation: ({ tx, qui, entree }) => contester(tx, qui, entree.inscription, entree.motif),
  journal: ({ entree }, r) => (r.etat === "envoyee" ? { action: "tournoi.contestation", cible: { genre: "inscription", id: entree.inscription } } : null),
});
