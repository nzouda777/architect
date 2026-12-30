import type { ComponentProps } from "react";
import type { AdmTournoi as Ecran } from "@/ecrans/admin/AdmTournoi/AdmTournoi";
import { ADMINISTRATRICE } from "./Admin";

export const AdmTournoi: ComponentProps<typeof Ecran> = {
  utilisateur: ADMINISTRATRICE,
  nom: "Tournoi de janvier : Trouver le mot",
  depart: { mois: "janvier", annee: "4", debut: "4 janvier 2027", finale: "31 janvier 2027" },
  jeux: [],
};
