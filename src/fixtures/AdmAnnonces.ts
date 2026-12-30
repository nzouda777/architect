import type { ComponentProps } from "react";
import type { AdmAnnonces as Ecran } from "@/ecrans/admin/AdmAnnonces/AdmAnnonces";
import { ADMINISTRATRICE } from "./Admin";

export const AdmAnnonces: ComponentProps<typeof Ecran> = {
  utilisateur: ADMINISTRATRICE,
  depart: { message: "Le 2 janvier, de 2 h à 4 h, Architect fait une pause d'entretien.", publics: ["enseignants", "parents", "ecoles"], du: "30 décembre 2026", au: "2 janvier 2027" },
  annonces: null,
};
