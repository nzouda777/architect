"use server";

import { z } from "zod";
import { DECORS } from "@/ecrans/eleve/MaisonDecors";
import { definirAction } from "@/server/acces/cadre";
import { acheter, poser } from "@/server/eleve/maison";

// La maison de l'élève. Le prix et le solde viennent de la base : la demande ne dit que le nom du décor.

const soi = { genre: "eleve" } as const;
const decor = z.enum(DECORS);

export const acheterDecor = definirAction({
  nom: "maison.acheter",
  acces: soi,
  entree: z.object({ decor }),
  operation: ({ tx, entree }) => acheter(tx, entree.decor),
});

export const poserDecor = definirAction({
  nom: "maison.poser",
  acces: soi,
  entree: z.object({ decor, pose: z.boolean() }),
  operation: async ({ tx, qui, entree }) => ({ etat: (await poser(tx, qui, entree.decor, entree.pose)) ? ("pose" as const) : ("inconnu" as const) }),
});
