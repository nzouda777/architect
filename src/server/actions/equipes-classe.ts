"use server";

import { z } from "zod";
import { definirAction } from "@/server/acces/cadre";
import type { Tx } from "@/server/db";
import { enseigne, mesClasses, type Qui } from "@/server/prof-a/commun";
import { formerEquipes } from "@/server/prof-a/equipes";

export const enregistrerEquipes = definirAction({
  nom: "prof.enregistrerEquipes",
  acces: { genre: "adulte", espace: "enseignant" },
  ligne: { champ: "classe", droit: (tx: Tx, id: string, qui: Qui) => enseigne(tx, id, qui) },
  entree: z.strictObject({ classe: z.uuid(), jeu: z.uuid(), places: z.array(z.strictObject({ eleve: z.uuid(), equipe: z.int().min(0).max(30) })).max(60) }),
  operation: async ({ tx, qui, entree }) => {
    const classe = (await mesClasses(tx, qui)).find((c) => c.id === entree.classe);
    return classe ? formerEquipes(tx, qui, classe, entree.jeu, entree.places) : { etat: "eleve" as const };
  },
  journal: ({ entree }) => ({ action: "equipes.formees", cible: { genre: "classe", id: entree.classe } }),
});
